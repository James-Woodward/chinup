import { describe, expect, it } from 'vitest';
import { noise } from '../../../test/poses';
import { finishCalibration, type Calibration } from './calibration';
import { MAX_CORRECTIONS, addCorrection, describeChanges, resetCorrections } from './feedback';
import type { Metrics } from './metrics';
import { scoreMetrics } from './scoring';

const DELAY = 3000;
const rand = noise(9);
const good = Array.from({ length: 30 }, () => ({ lean: 100, faceForward: 0.5 }));
const natural = Array.from({ length: 100 }, () => ({
  lean: 100 + rand(),
  faceForward: 0.5 + 0.002 * rand(),
}));
const slouch = Array.from({ length: 30 }, () => ({ lean: 110, faceForward: 0.5 }));

/** `headOnly` uses a slouch that moves the head too, since lean can't be used then. */
function calibrated(headOnly = false): Calibration {
  const s = headOnly ? slouch.map((m) => ({ ...m, faceForward: 0.56 })) : slouch;
  const r = finishCalibration({ good, natural, slouch: s }, DELAY, 0, { headOnly });
  if (!r.ok) throw new Error('test calibration failed');
  return r.calibration;
}

const clip = (m: Metrics, n = 30) => Array.from({ length: n }, () => m);
const alerts = (cal: Calibration, m: Metrics) =>
  scoreMetrics(m, cal.baseline, 1, new Set(Object.keys(cal.thresholds) as never), cal.thresholds)
    .score >= 1;

describe('addCorrection: "I\'m slouching"', () => {
  it('saves the clip and re-learns, catching a slouch calibration missed', () => {
    const cal = calibrated();
    const forward = { lean: 100.5, faceForward: 0.58 };
    expect(alerts(cal, forward)).toBe(false);

    const r = addCorrection(cal, 'missed-slouch', clip(forward, 20), 1, DELAY);
    expect(r).toMatchObject({ ok: true, overrode: false });
    expect(r.ok && r.calibration.corrections).toHaveLength(1);
    expect(r.ok && alerts(r.calibration, forward)).toBe(true);
    expect(r.ok && alerts(r.calibration, { lean: 110, faceForward: 0.5 })).toBe(true);
  });

  it("doesn't save a slouch it can't tell apart from a posture marked fine", () => {
    const fine = addCorrection(
      calibrated(),
      'false-alarm',
      clip({ lean: 106, faceForward: 0.5 }),
      1,
      DELAY,
    );
    expect(fine.ok).toBe(true);
    const r =
      fine.ok &&
      addCorrection(
        fine.calibration,
        'missed-slouch',
        clip({ lean: 105.5, faceForward: 0.5 }, 20),
        2,
        DELAY,
      );
    expect(r).toEqual({ ok: false, reason: 'no-difference' });
  });

  it("doesn't save a slouch that looks just like good posture (so the count doesn't grow)", () => {
    expect(
      addCorrection(
        calibrated(),
        'missed-slouch',
        clip({ lean: 100, faceForward: 0.5 }, 20),
        1,
        DELAY,
      ),
    ).toEqual({ ok: false, reason: 'no-difference' });
  });

  it('outranks the "work as usual" recording when that included the slouch, and says so', () => {
    const workedSlouched = natural.map((m, i) => (i >= 50 && i < 90 ? { ...m, lean: 105 } : m));
    const r = finishCalibration({ good, natural: workedSlouched, slouch }, DELAY, 0);
    const cal = r.ok ? r.calibration : calibrated();
    const taught = addCorrection(
      cal,
      'missed-slouch',
      clip({ lean: 104.5, faceForward: 0.5 }, 20),
      1,
      DELAY,
    );
    expect(taught).toMatchObject({ ok: true, overrode: true });
    expect(taught.ok && alerts(taught.calibration, { lean: 104.5, faceForward: 0.5 })).toBe(true);
  });
});

describe('addCorrection: "That was fine"', () => {
  it('stops alerting on that posture, but still on the calibration slouch', () => {
    const cal = calibrated();
    const leaning = { lean: 106, faceForward: 0.5 };
    expect(alerts(cal, leaning)).toBe(true);

    const r = addCorrection(cal, 'false-alarm', clip(leaning), 1, DELAY);
    expect(r.ok && alerts(r.calibration, leaning)).toBe(false);
    expect(r.ok && alerts(r.calibration, { lean: 110, faceForward: 0.5 })).toBe(true);
  });

  it('refuses to mark the calibration slouch itself as fine, and changes nothing', () => {
    const cal = calibrated();
    expect(
      addCorrection(cal, 'false-alarm', clip({ lean: 110, faceForward: 0.5 }), 1, DELAY),
    ).toEqual({
      ok: false,
      reason: 'conflict',
    });
    expect(cal.corrections).toEqual([]);
  });
});

describe('corrections bookkeeping', () => {
  it('needs at least one frame', () => {
    expect(addCorrection(calibrated(), 'missed-slouch', [], 1, DELAY)).toEqual({
      ok: false,
      reason: 'no-frames',
    });
  });

  it(`keeps only the newest ${MAX_CORRECTIONS} corrections`, () => {
    let cal = calibrated();
    for (let i = 0; i < MAX_CORRECTIONS + 5; i++) {
      const r = addCorrection(cal, 'false-alarm', clip({ lean: 101, faceForward: 0.5 }), i, DELAY);
      if (r.ok) cal = r.calibration;
    }
    expect(cal.corrections).toHaveLength(MAX_CORRECTIONS);
    expect(cal.corrections[0]!.at).toBe(5);
  });

  it('leaves shoulder measurements out of clips in head-only mode', () => {
    const r = addCorrection(
      calibrated(true),
      'missed-slouch',
      clip({ lean: 120, faceForward: 0.6 }, 20),
      1,
      DELAY,
    );
    expect(r.ok && r.calibration.corrections[0]!.frames[0]).toEqual({ faceForward: 0.6 });
  });

  it('reset goes back to exactly what calibration learned', () => {
    const cal = calibrated();
    const r = addCorrection(
      cal,
      'missed-slouch',
      clip({ lean: 100.5, faceForward: 0.58 }, 20),
      1,
      DELAY,
    );
    expect(r.ok).toBe(true);
    const reset = r.ok ? resetCorrections(r.calibration, DELAY) : cal;
    expect(reset.corrections).toEqual([]);
    expect(reset.thresholds).toEqual(cal.thresholds);
  });
});

describe('describeChanges', () => {
  it('lists what a re-learn changed, in plain terms', () => {
    expect(
      describeChanges(
        { lean: 0.05, faceLow: 0.04, headPitch: 6 },
        { lean: 0.03, faceLow: 0.06, faceForward: 0.02 },
      ),
    ).toEqual([
      { metric: 'faceLow', change: 'relaxed' },
      { metric: 'faceForward', change: 'added' },
      { metric: 'headPitch', change: 'removed' },
      { metric: 'lean', change: 'stricter' },
    ]);
  });

  it('ignores rounding-level differences', () => {
    expect(describeChanges({ lean: 0.05 }, { lean: 0.050_001 })).toEqual([]);
  });
});
