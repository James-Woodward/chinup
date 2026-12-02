import type { FeedbackKind } from './feedback';
import { learnThresholds, type LearnedThresholds } from './learning';
import { HEAD_ONLY_METRICS, type Framing, type MetricName, type Metrics } from './metrics';
import { medianBaseline, type Thresholds } from './scoring';

/** Everything the monitor needs to judge posture for this person and camera setup. */
export interface Calibration {
  baseline: Metrics;
  thresholds: Thresholds;
  rejected: MetricName[];
  quality: 'good' | 'weak';
  createdAt: number;
  /** The shoulders were out of the picture, so only face-based measurements were learned. */
  headOnly: boolean;
  /** The calibration recordings, kept so thresholds can be re-learned when the user corrects. */
  samples: CalibrationSamples;
  /** "That was fine" / "I'm slouching" clips, oldest first. */
  corrections: Correction[];
}

/** A few seconds of the user's posture, labelled by their feedback click. */
export interface Correction {
  kind: FeedbackKind;
  at: number;
  frames: Metrics[];
}

export interface CalibrationOptions {
  headOnly?: boolean;
}

/** Best first guess for the setup screen: head-only unless the shoulders are clearly in view. */
export const guessHeadOnly = (framing: Framing) => !(framing.shoulders && !framing.shouldersAtEdge);

/** Keep only the measurements that don't depend on the shoulders. */
export function withoutShoulders(m: Metrics): Metrics {
  return Object.fromEntries(
    Object.entries(m).filter(([name]) => HEAD_ONLY_METRICS.has(name as MetricName)),
  );
}

export type CalibrationStepKey =
  'prepGood' | 'good' | 'prepNatural' | 'natural' | 'prepSlouch' | 'slouch';

/** What the camera is on: a desktop monitor, or a laptop's built-in camera. Shapes the advice. */
export type CameraSetup = 'desk' | 'laptop';

/** Automatic: timers move every step on. Step by step: each "get ready" waits for Next. */
export type CalibrationMode = 'auto' | 'manual';

export interface CalibrationStep {
  key: CalibrationStepKey;
  /** Duration in automatic mode. Recording steps last this long in both modes. */
  ms: number;
  /** Samples from this step are collected (prep steps give the user time to get ready). */
  collect: boolean;
}

export const CALIBRATION_STEPS: readonly CalibrationStep[] = [
  { key: 'prepGood', ms: 3000, collect: false },
  { key: 'good', ms: 3000, collect: true },
  { key: 'prepNatural', ms: 0, collect: false }, // automatic mode goes straight on, with a chime
  { key: 'natural', ms: 10000, collect: true },
  { key: 'prepSlouch', ms: 3000, collect: false },
  { key: 'slouch', ms: 3000, collect: true },
];

export const CALIBRATION_AUTO_MS = CALIBRATION_STEPS.reduce((sum, s) => sum + s.ms, 0);

/** Where a calibration run is: which step, and when that step started. */
export interface CalibrationProgress {
  mode: CalibrationMode;
  index: number;
  startedAt: number;
}

const waitsForNext = (p: CalibrationProgress) =>
  p.mode === 'manual' && !CALIBRATION_STEPS[p.index]!.collect;

export const startProgress = (mode: CalibrationMode, now: number): CalibrationProgress => ({
  mode,
  index: 0,
  startedAt: now,
});

/** Move past every timed step that has finished by `now`. Null once the last step is over. */
export function advanceProgress(p: CalibrationProgress, now: number): CalibrationProgress | null {
  let { index, startedAt } = p;
  for (;;) {
    if (waitsForNext({ ...p, index })) return { ...p, index, startedAt };
    const end = startedAt + CALIBRATION_STEPS[index]!.ms;
    if (now < end) return { ...p, index, startedAt };
    index++;
    startedAt = end;
    if (index >= CALIBRATION_STEPS.length) return null;
  }
}

/** The user pressed Next: start the recording that follows. Ignored while recording. */
export function pressNext(p: CalibrationProgress, now: number): CalibrationProgress {
  return waitsForNext(p) ? { ...p, index: p.index + 1, startedAt: now } : p;
}

export interface ProgressView {
  step: CalibrationStep;
  /** Null while waiting for Next. */
  remainingMs: number | null;
  /** Automatic mode only: time left for the whole calibration. */
  totalRemainingMs: number | null;
}

export function viewProgress(p: CalibrationProgress, now: number): ProgressView {
  const step = CALIBRATION_STEPS[p.index]!;
  if (waitsForNext(p)) return { step, remainingMs: null, totalRemainingMs: null };
  const remainingMs = Math.max(0, p.startedAt + step.ms - now);
  const later = CALIBRATION_STEPS.slice(p.index + 1).reduce((sum, s) => sum + s.ms, 0);
  return {
    step,
    remainingMs,
    totalRemainingMs: p.mode === 'auto' ? remainingMs + later : null,
  };
}

export interface CalibrationSamples {
  good: Metrics[];
  natural: Metrics[];
  slouch: Metrics[];
}

export type CalibrationResult =
  | { ok: true; calibration: Calibration; learned: LearnedThresholds }
  | { ok: false; reason: 'not-visible' | 'no-difference'; learned?: LearnedThresholds };

const NATURAL_MS = CALIBRATION_STEPS.find((s) => s.key === 'natural')!.ms;

/**
 * Learn thresholds from the calibration recordings plus any corrections. Learning uses the same
 * alert delay as live detection, converted to samples using the rate actually achieved during
 * the "natural" step.
 */
export function learnCalibration(
  samples: CalibrationSamples,
  corrections: readonly Correction[],
  alertDelayMs: number,
): { baseline: Metrics; learned: LearnedThresholds } | null {
  const baseline = medianBaseline(samples.good);
  if (Object.keys(baseline).length === 0) return null;
  const sustainSamples = Math.max(
    1,
    Math.round((alertDelayMs * samples.natural.length) / NATURAL_MS),
  );
  const clips = (kind: FeedbackKind) =>
    corrections.filter((c) => c.kind === kind).map((c) => c.frames);
  const learned = learnThresholds(
    baseline,
    [samples.natural, ...clips('false-alarm')],
    [samples.slouch, ...clips('missed-slouch')],
    { sustainSamples },
  );
  return { baseline, learned };
}

/** Turn the three recorded steps into a calibration. */
export function finishCalibration(
  samples: CalibrationSamples,
  alertDelayMs: number,
  now: number,
  { headOnly = false }: CalibrationOptions = {},
): CalibrationResult {
  if (headOnly)
    samples = {
      good: samples.good.map(withoutShoulders),
      natural: samples.natural.map(withoutShoulders),
      slouch: samples.slouch.map(withoutShoulders),
    };
  const result = learnCalibration(samples, [], alertDelayMs);
  if (!result) return { ok: false, reason: 'not-visible' };
  const { baseline, learned } = result;
  if (learned.quality === 'none') return { ok: false, reason: 'no-difference', learned };

  return {
    ok: true,
    learned,
    calibration: {
      baseline,
      thresholds: learned.thresholds,
      rejected: learned.rejected,
      quality: learned.quality,
      createdAt: now,
      headOnly,
      samples,
      corrections: [],
    },
  };
}
