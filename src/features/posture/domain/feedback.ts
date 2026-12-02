import { learnCalibration, withoutShoulders, type Calibration } from './calibration';
import { METRIC_NAMES, type MetricName, type Metrics } from './metrics';
import type { Thresholds } from './scoring';

/**
 * "Teach as you go": each click saves a few seconds of the user's posture as a labelled example,
 * then every threshold is re-learned from the calibration recordings plus all saved examples.
 *
 * - `false-alarm` ("That was fine"): the clip joins "normal movement", so it stops alerting.
 * - `missed-slouch` ("I'm slouching"): the clip joins the slouches, so it alerts next time,
 *   through whichever measurement separates it best, even one calibration had discarded.
 *
 * Re-learning (rather than nudging one number) keeps every correction consistent with all the
 * others, so they add up instead of undoing each other.
 */
export type FeedbackKind = 'false-alarm' | 'missed-slouch';

/** Enough to adapt over a few days of use without old clips outweighing calibration. */
export const MAX_CORRECTIONS = 20;

export type CorrectionResult =
  | {
      ok: true;
      calibration: Calibration;
      /**
       * A slouch caught only by overruling the calibration's "work as usual" recording, so
       * alerts may now fire during similar work (the user can then say "That was fine").
       */
      overrode: boolean;
    }
  /**
   * Nothing saved. no-frames: nothing usable was recorded; conflict: "fine" contradicts the
   * calibration slouch; no-difference: a slouch that looks like good posture or a "fine" one.
   */
  | { ok: false; reason: 'no-frames' | 'conflict' | 'no-difference' };

function relearn(
  calibration: Calibration,
  corrections: Calibration['corrections'],
  alertDelayMs: number,
) {
  const result = learnCalibration(calibration.samples, corrections, alertDelayMs);
  if (!result) return null;
  const { learned } = result;
  if (learned.quality === 'none') return null;
  const updated: Calibration = {
    ...calibration,
    corrections,
    thresholds: learned.thresholds,
    rejected: learned.rejected,
    quality: learned.quality,
  };
  return { calibration: updated, learned };
}

export function addCorrection(
  calibration: Calibration,
  kind: FeedbackKind,
  frames: readonly Metrics[],
  at: number,
  alertDelayMs: number,
): CorrectionResult {
  const clip = calibration.headOnly ? frames.map(withoutShoulders) : [...frames];
  if (clip.length === 0) return { ok: false, reason: 'no-frames' };

  const corrections = [...calibration.corrections, { kind, at, frames: clip }].slice(
    -MAX_CORRECTIONS,
  );
  const result = relearn(calibration, corrections, alertDelayMs);
  if (!result) return { ok: false, reason: 'conflict' };

  if (kind === 'false-alarm') return { ok: true, calibration: result.calibration, overrode: false };
  // The new slouch is the last slouch example; index 0 is the calibration recording.
  const index = corrections.filter((c) => c.kind === 'missed-slouch').length;
  // A clip that changes nothing isn't kept: it would only clutter the saved corrections.
  if (result.learned.uncovered.includes(index)) return { ok: false, reason: 'no-difference' };
  return {
    ok: true,
    calibration: result.calibration,
    overrode: result.learned.overridden.includes(index),
  };
}

/** Forget every correction: back to exactly what calibration learned. */
export function resetCorrections(calibration: Calibration, alertDelayMs: number): Calibration {
  return relearn(calibration, [], alertDelayMs)?.calibration ?? { ...calibration, corrections: [] };
}

export interface ThresholdChange {
  metric: MetricName;
  /** added/removed: started/stopped watching it; stricter/relaxed: alerts sooner/later. */
  change: 'added' | 'removed' | 'stricter' | 'relaxed';
}

/** Below this relative difference a threshold counts as unchanged (re-learning rounding). */
const SAME = 0.005;

/** What a re-learn changed, in measurement order, so the user can see that it improved. */
export function describeChanges(before: Thresholds, after: Thresholds): ThresholdChange[] {
  return METRIC_NAMES.flatMap((metric): ThresholdChange[] => {
    const a = before[metric];
    const b = after[metric];
    if (a === undefined && b === undefined) return [];
    if (a === undefined) return [{ metric, change: 'added' }];
    if (b === undefined) return [{ metric, change: 'removed' }];
    if (Math.abs(b - a) <= SAME * Math.abs(a)) return [];
    return [{ metric, change: b < a ? 'stricter' : 'relaxed' }];
  });
}
