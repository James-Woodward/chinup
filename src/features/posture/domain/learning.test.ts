import { describe, expect, it } from 'vitest';
import { H, W, noise, sideHeadPose, topDownPose } from '../../../test/poses';
import type { Calibration } from './calibration';
import { learnThresholds } from './learning';
import { computeMetrics, type Metrics } from './metrics';
import { initialMonitorState, step } from './monitor';
import { medianBaseline } from './scoring';

/** Replay a series through the real monitor (10 fps, 3 s delay). Did it alert? */
function wouldAlert(series: readonly Metrics[], calibration: Calibration) {
  let state = initialMonitorState();
  return series.some((metrics, i) => {
    const r = step(state, { now: i * 100, metrics, framing: null, brightness: 120 }, calibration, {
      alertDelayMs: 3000,
      sensitivity: 1,
      disabled: new Set(),
    });
    state = r.state;
    return r.alert !== null;
  });
}

const asCalibration = (
  baseline: Metrics,
  learned: ReturnType<typeof learnThresholds>,
): Calibration => ({
  baseline,
  thresholds: learned.thresholds,
  rejected: learned.rejected,
  quality: learned.quality === 'none' ? 'weak' : learned.quality,
  createdAt: 0,
  headOnly: false,
  samples: { good: [], natural: [], slouch: [] },
  corrections: [],
});

const holding = (m: Metrics) => Array.from({ length: 40 }, () => m);

describe('learnThresholds', () => {
  it('ignores brief glances that spike past a smaller but held slouch', () => {
    const glancing = Array.from({ length: 60 }, (_, i) => ({
      lean: i % 20 >= 15 ? 112 : 100 + (i % 3) - 1,
    }));
    const held = Array.from({ length: 30 }, (_, i) => ({ lean: 106 + (i % 2) }));
    const learned = learnThresholds({ lean: 100 }, [glancing], [held], { sustainSamples: 30 });

    expect(learned.quality).toBe('good');
    const cal = asCalibration({ lean: 100 }, learned);
    expect(wouldAlert([...glancing, ...glancing], cal)).toBe(false);
    expect(
      wouldAlert(
        Array.from({ length: 50 }, (_, i) => held[i % 30]!),
        cal,
      ),
    ).toBe(true);
  });

  it('uses weak separation with a warning instead of refusing', () => {
    const natural = Array.from({ length: 60 }, () => ({ lean: 103 }));
    const learned = learnThresholds(
      { lean: 100 },
      [natural],
      [Array.from({ length: 30 }, () => ({ lean: 104 }))],
      {
        sustainSamples: 30,
      },
    );
    expect(learned.quality).toBe('weak');
    expect(learned.thresholds.lean).toBeDefined();
  });

  it('refuses when the slouch looks exactly like normal movement', () => {
    const same = Array.from({ length: 60 }, () => ({ lean: 103 }));
    expect(
      learnThresholds({ lean: 100 }, [same], [same.slice(0, 30)], { sustainSamples: 30 }).quality,
    ).toBe('none');
  });

  it('works from a camera high above the head using face-only metrics', () => {
    const rand = noise();
    const frame = (drop: number, closer: number) =>
      computeMetrics(topDownPose(drop, closer, rand), undefined, W, H).metrics;
    const good = Array.from({ length: 30 }, () => frame(0, 0));
    const natural = Array.from({ length: 60 }, (_, i) =>
      i % 20 >= 16 ? frame(0.05, 0.02) : frame(0, 0),
    );
    const slouch = Array.from({ length: 30 }, () => frame(0.035, 0.06));

    const baseline = medianBaseline(good);
    const learned = learnThresholds(baseline, [natural], [slouch], { sustainSamples: 30 });
    expect(learned.quality).toBe('good');

    const cal = asCalibration(baseline, learned);
    expect(wouldAlert([...natural, ...natural, ...natural], cal)).toBe(false);
    expect(
      wouldAlert(
        Array.from({ length: 50 }, () => frame(0.035, 0.06)),
        cal,
      ),
    ).toBe(true);
  });

  it('works from the side with only the head in view, by tracking the head moving forward', () => {
    const rand = noise(11);
    const frame = (forward: number, drop: number) =>
      computeMetrics(sideHeadPose(forward, drop, rand), undefined, W, H).metrics;
    const good = Array.from({ length: 30 }, () => frame(0, 0));
    // Typing, with a brief glance down at the keyboard now and then.
    const natural = Array.from({ length: 60 }, (_, i) =>
      i % 20 >= 17 ? frame(0.01, 0.05) : frame(0.008 * rand(), 0.008 * rand()),
    );
    // A real side-view slouch: mostly forward, barely down.
    const slouch = Array.from({ length: 30 }, () => frame(0.07, 0.01));

    const baseline = medianBaseline(good);
    const learned = learnThresholds(baseline, [natural], [slouch], { sustainSamples: 30 });
    expect(learned.quality).toBe('good');
    expect(learned.thresholds.faceForward).toBeDefined();

    const cal = asCalibration(baseline, learned);
    expect(wouldAlert([...natural, ...natural, ...natural], cal)).toBe(false);
    expect(
      wouldAlert(
        Array.from({ length: 50 }, () => frame(0.07, 0.01)),
        cal,
      ),
    ).toBe(true);
  });

  describe('from several examples (calibration plus corrections)', () => {
    const rand = noise(5);
    const natural = Array.from({ length: 100 }, () => ({
      lean: 100 + rand(),
      faceForward: 0.5 + 0.002 * rand(),
    }));
    const calSlouch = Array.from({ length: 30 }, () => ({ lean: 110, faceForward: 0.5 }));
    const opts = { sustainSamples: 30 };

    it('catches a taught slouch through a measurement calibration had discarded', () => {
      const before = learnThresholds({ lean: 100, faceForward: 0.5 }, [natural], [calSlouch], opts);
      expect(before.thresholds.faceForward).toBeUndefined();

      const taught = Array.from({ length: 20 }, () => ({ lean: 100.5, faceForward: 0.58 }));
      const after = learnThresholds(
        { lean: 100, faceForward: 0.5 },
        [natural],
        [calSlouch, taught],
        opts,
      );
      expect(after.thresholds.faceForward).toBeDefined();
      expect(after.uncovered).toEqual([]);
      const cal = asCalibration({ lean: 100, faceForward: 0.5 }, after);
      expect(wouldAlert(holding({ lean: 100.5, faceForward: 0.58 }), cal)).toBe(true);
      expect(wouldAlert(holding({ lean: 110, faceForward: 0.5 }), cal)).toBe(true);
      expect(wouldAlert([...natural, ...natural], cal)).toBe(false);
    });

    it('stops alerting on a posture the user said was fine, but still on the real slouch', () => {
      const fine = Array.from({ length: 30 }, () => ({ lean: 106, faceForward: 0.5 }));
      const learned = learnThresholds(
        { lean: 100, faceForward: 0.5 },
        [natural, fine],
        [calSlouch],
        opts,
      );
      const cal = asCalibration({ lean: 100, faceForward: 0.5 }, learned);
      expect(wouldAlert(holding({ lean: 106, faceForward: 0.5 }), cal)).toBe(false);
      expect(wouldAlert(holding({ lean: 110, faceForward: 0.5 }), cal)).toBe(true);
    });

    it('reports a taught slouch it cannot tell apart from postures marked fine', () => {
      const fine = Array.from({ length: 30 }, () => ({ lean: 106, faceForward: 0.5 }));
      const sameAsFine = Array.from({ length: 20 }, () => ({ lean: 105.5, faceForward: 0.5 }));
      const learned = learnThresholds(
        { lean: 100, faceForward: 0.5 },
        [natural, fine],
        [calSlouch, sameAsFine],
        opts,
      );
      expect(learned.uncovered).toEqual([1]);
      expect(learned.quality).not.toBe('none'); // the calibration slouch is still caught
    });

    it('lets a taught slouch outrank the "work as usual" recording (user report: click did nothing)', () => {
      // During "work as usual" the user leaned in to 105 for a while: that was really a slouch.
      const workedSlouched = natural.map((m, i) => (i >= 50 && i < 90 ? { ...m, lean: 105 } : m));
      const taught = Array.from({ length: 20 }, () => ({ lean: 104.5, faceForward: 0.5 }));
      const learned = learnThresholds(
        { lean: 100, faceForward: 0.5 },
        [workedSlouched],
        [calSlouch, taught],
        opts,
      );
      expect(learned.uncovered).toEqual([]);
      expect(learned.overridden).toEqual([1]);
      const cal = asCalibration({ lean: 100, faceForward: 0.5 }, learned);
      expect(wouldAlert(holding({ lean: 104.5, faceForward: 0.5 }), cal)).toBe(true);
      expect(wouldAlert(holding({ lean: 100.5, faceForward: 0.5 }), cal)).toBe(false); // upright
    });
  });
});
