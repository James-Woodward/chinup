import { describe, expect, it } from 'vitest';
import {
  CALIBRATION_AUTO_MS,
  advanceProgress,
  finishCalibration,
  pressNext,
  startProgress,
  viewProgress,
  type CalibrationProgress,
} from './calibration';
import { decideAlert, REMINDER_MS } from './alertPolicy';

/** Advance to `now`, returning the step key (or 'done'). */
function at(p: CalibrationProgress | null, now: number) {
  const next = p && advanceProgress(p, now);
  return { p: next, key: next ? viewProgress(next, now).step.key : 'done' };
}

describe('calibration progress: automatic', () => {
  it('walks through the timed steps in order and ends after 22 s', () => {
    const start = startProgress('auto', 0);
    expect(at(start, 0).key).toBe('prepGood');
    expect(at(start, 3000).key).toBe('good');
    expect(at(start, 6000).key).toBe('natural'); // no separate "get ready" in automatic mode
    expect(at(start, 16_000).key).toBe('prepSlouch');
    expect(at(start, 19_000).key).toBe('slouch');
    expect(at(start, CALIBRATION_AUTO_MS).key).toBe('done');
  });

  it('reports the time left in the step and overall', () => {
    const p = advanceProgress(startProgress('auto', 0), 1000)!;
    expect(viewProgress(p, 1000)).toMatchObject({ remainingMs: 2000, totalRemainingMs: 21_000 });
  });
});

describe('calibration progress: step by step', () => {
  it('waits on each "get ready" step until Next, then records for a fixed time', () => {
    let p: CalibrationProgress | null = startProgress('manual', 0);
    expect(at(p, 60_000).key).toBe('prepGood'); // waits as long as it takes
    expect(viewProgress(p, 60_000).remainingMs).toBeNull();

    p = pressNext(p, 60_000);
    expect(at(p, 61_000).key).toBe('good');
    expect(at(p, 63_000).key).toBe('prepNatural');

    p = pressNext(at(p, 63_000).p!, 70_000);
    expect(at(p, 75_000).key).toBe('natural');
    expect(at(p, 80_000).key).toBe('prepSlouch');

    p = pressNext(at(p, 80_000).p!, 90_000);
    expect(at(p, 92_000).key).toBe('slouch');
    expect(at(p, 93_000).key).toBe('done');
  });

  it('ignores Next while a step is recording', () => {
    const recording = pressNext(startProgress('manual', 0), 0);
    expect(pressNext(recording, 1000)).toEqual(recording);
  });
});

describe('finishCalibration', () => {
  const natural = Array.from({ length: 100 }, () => ({ lean: 100 + Math.random() }));
  const slouch = Array.from({ length: 30 }, () => ({ lean: 110 }));

  it('produces a calibration with learned thresholds', () => {
    const r = finishCalibration({ good: [{ lean: 100 }], natural, slouch }, 3000, 42);
    expect(r).toMatchObject({
      ok: true,
      calibration: { createdAt: 42, thresholds: { lean: expect.any(Number) } },
    });
    expect(r.ok && r.calibration.thresholds.lean).toBeGreaterThan(0.01);
  });

  it('leaves out every measurement that needs shoulders in head-only mode', () => {
    const r = finishCalibration(
      {
        good: [{ lean: 100, faceForward: 0.5 }],
        natural: natural.map((m) => ({ ...m, faceForward: 0.5 })),
        slouch: slouch.map((m) => ({ ...m, faceForward: 0.6 })),
      },
      3000,
      0,
      { headOnly: true },
    );
    expect(r).toMatchObject({
      ok: true,
      calibration: { headOnly: true, thresholds: { faceForward: expect.any(Number) } },
    });
    expect(r.ok && 'lean' in r.calibration.thresholds).toBe(false);
    expect(r.ok && 'lean' in r.calibration.baseline).toBe(false);
  });

  it('fails clearly when the person was not visible', () => {
    expect(finishCalibration({ good: [], natural, slouch }, 3000, 0)).toEqual({
      ok: false,
      reason: 'not-visible',
    });
  });

  it('fails clearly when the slouch looks like normal movement', () => {
    const same = Array.from({ length: 30 }, () => ({ lean: 100.5 }));
    const r = finishCalibration({ good: [{ lean: 100 }], natural, slouch: same }, 3000, 0);
    expect(r).toMatchObject({ ok: false, reason: 'no-difference' });
  });
});

describe('alert policy', () => {
  it('alerts on every new episode and reminds while it lasts', () => {
    expect(decideAlert({ episodeAlerted: false, lastAlertAt: 0 }, 20_000)).toBe('alert');
    expect(decideAlert({ episodeAlerted: true, lastAlertAt: 0 }, 5_000)).toBeNull();
    expect(decideAlert({ episodeAlerted: true, lastAlertAt: 0 }, REMINDER_MS)).toBe('reminder');
  });
});
