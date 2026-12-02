import { METRIC_INFO, METRIC_NAMES, type MetricName, type Metrics } from './metrics';
import { SMOOTHING, deviation, type Thresholds } from './scoring';

function percentile(values: number[], p: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

export interface LearnedThresholds {
  thresholds: Thresholds;
  /** Metrics that couldn't tell the user's slouch apart from their normal movement. */
  rejected: MetricName[];
  /** Per metric: how far normal movement and the (first) slouch moved it. For display/debugging. */
  details: Partial<Record<MetricName, { natural: number; slouch: number }>>;
  /** good = every slouch clearly separated; weak = some only slightly; none = can't tell apart. */
  quality: 'good' | 'weak' | 'none';
  /** Indexes of slouch examples that no metric can tell apart from normal movement. */
  uncovered: number[];
  /**
   * Indexes of taught slouches caught only by overruling the calibration's "work as usual"
   * recording: alerts may now also fire during similar work, until the user says it was fine.
   */
  overridden: number[];
}

export interface LearnOptions {
  /** How many consecutive samples a deviation must last to alert (alert delay × sample rate). */
  sustainSamples: number;
  /** Must match the live smoothing so learning sees what detection sees. */
  smoothing?: number;
}

/**
 * Separate recordings, smoothed independently. Index 0 is always the calibration recording;
 * the rest are the user's corrections (their explicit labels).
 */
export type Examples = readonly (readonly Metrics[])[];

/** Same exponential smoothing as live detection, over one metric's series. */
function smooth(values: readonly number[], alpha: number): number[] {
  const out: number[] = [];
  for (const v of values)
    out.push(out.length ? out[out.length - 1]! + alpha * (v - out[out.length - 1]!) : v);
  return out;
}

/** Largest deviation held for `window` consecutive samples (max over windows of the window minimum). */
function sustainedMax(values: readonly number[], window: number): number {
  const w = Math.max(1, Math.min(window, values.length));
  let best = -Infinity;
  for (let i = 0; i + w <= values.length; i++) {
    let lo = Infinity;
    for (let j = i; j < i + w; j++) lo = Math.min(lo, values[j]!);
    best = Math.max(best, lo);
  }
  return best;
}

const count = (series: readonly (readonly unknown[])[]) => series.reduce((n, s) => n + s.length, 0);

interface Candidate {
  name: MetricName;
  naturalDev: number;
  /** Normal movement according to the user's explicit "That was fine" clips only. */
  explicitNaturalDev: number;
  /** Typical deviation of each slouch example, or null when the metric wasn't visible in it. */
  slouchDevs: (number | null)[];
}

/**
 * Learn a threshold per metric from this user, in this camera setup:
 * place it between how much the metric moves during *normal* movement and how much
 * it moves when they *slouch*. Metrics where the two overlap are rejected, which is
 * what makes detection work from any camera angle.
 *
 * "Normal movement" is the largest deviation *held for the alert delay*, after the same
 * smoothing live detection uses, because a brief glance can never trigger an alert,
 * so it must not count against the slouch either.
 *
 * Several examples of each are supported: the calibration recording plus the user's
 * corrections ("That was fine" adds normal movement, "I'm slouching" adds a slouch).
 * Every slouch example should be caught by at least one metric, so:
 * 1. metrics that separate a slouch *clearly* are used for every slouch they separate clearly;
 * 2. any slouch still uncaught borrows the metric that separates it best, even if weakly;
 * 3. a *taught* slouch still uncaught outranks the 10-second "work as usual" recording (people
 *    often slouch while working, so that recording can contain the very slouch they mean) and is
 *    separated only from good posture and the postures the user explicitly marked fine.
 */
export function learnThresholds(
  baseline: Metrics,
  natural: Examples,
  slouch: Examples,
  { sustainSamples, smoothing = SMOOTHING }: LearnOptions,
): LearnedThresholds {
  const rejected: MetricName[] = [];
  const details: LearnedThresholds['details'] = {};
  const candidates: Candidate[] = [];

  for (const name of METRIC_NAMES) {
    const b = baseline[name];
    if (b === undefined) continue;
    const devs = (samples: readonly Metrics[]) =>
      smooth(
        samples
          .map((s) => s[name])
          .filter((v): v is number => v !== undefined)
          .map((v) => deviation(name, v, b)),
        smoothing,
      );
    const nat = natural.map(devs);
    const sl = slouch.map(devs);
    if (count(nat) < count(natural) * 0.5 || count(nat) === 0 || count(sl) === 0) {
      rejected.push(name); // not reliably visible
      continue;
    }
    const held = (series: number[][]) =>
      Math.max(
        0,
        ...series.filter((s) => s.length > 0).map((s) => sustainedMax(s, sustainSamples)),
      );
    const naturalDev = held(nat);
    const explicitNaturalDev = held(nat.slice(1));
    // A slouch example counts for a metric only if the metric was visible for most of it.
    const slouchDevs = sl.map((s, i) =>
      s.length >= slouch[i]!.length * 0.5 && s.length > 0 ? percentile(s, 0.5) : null,
    );
    details[name] = { natural: naturalDev, slouch: slouchDevs.find((d) => d !== null) ?? 0 };
    candidates.push({ name, naturalDev, explicitNaturalDev, slouchDevs });
  }

  const gap = (c: Candidate, i: number) => (c.slouchDevs[i] ?? -Infinity) - c.naturalDev;
  const limit = (c: Candidate) => METRIC_INFO[c.name].limit;
  const thresholds: Thresholds = {};
  const setBelow = (c: Candidate, i: number) => {
    const t = c.naturalDev + 0.5 * gap(c, i);
    thresholds[c.name] = Math.min(thresholds[c.name] ?? Infinity, t);
  };

  // 1. Clear separations.
  const clearlyCaught = new Set<number>();
  for (const c of candidates)
    slouch.forEach((_, i) => {
      if (gap(c, i) >= limit(c) * 0.3) {
        setBelow(c, i);
        clearlyCaught.add(i);
      }
    });

  // 2. Weak separations, only for slouches nothing catches clearly.
  const uncovered: number[] = [];
  let weak = false;
  slouch.forEach((_, i) => {
    if (clearlyCaught.has(i)) return;
    const best = candidates
      .filter((c) => gap(c, i) > limit(c) * 0.1) // below this the "difference" is just noise
      .toSorted((a, b) => gap(b, i) / limit(b) - gap(a, i) / limit(a))[0];
    if (!best) {
      uncovered.push(i);
      return;
    }
    setBelow(best, i);
    weak = true;
  });

  // 3. Taught slouches still uncaught: the user's explicit labels outrank calibration's guess.
  const overridden: number[] = [];
  const explicitGap = (c: Candidate, i: number) =>
    (c.slouchDevs[i] ?? -Infinity) - c.explicitNaturalDev;
  for (const i of uncovered.filter((index) => index > 0)) {
    const best = candidates
      .filter((c) => explicitGap(c, i) > limit(c) * 0.1)
      .toSorted((a, b) => explicitGap(b, i) / limit(b) - explicitGap(a, i) / limit(a))[0];
    if (!best) continue;
    const t = best.explicitNaturalDev + 0.5 * explicitGap(best, i);
    thresholds[best.name] = Math.min(thresholds[best.name] ?? Infinity, t);
    overridden.push(i);
  }
  const stillUncovered = uncovered.filter((i) => !overridden.includes(i));

  for (const c of candidates) if (thresholds[c.name] === undefined) rejected.push(c.name);
  const caughtAny = Object.keys(thresholds).length > 0;
  const quality = !caughtAny || stillUncovered.includes(0) ? 'none' : weak ? 'weak' : 'good';
  return { thresholds, rejected, details, quality, uncovered: stillUncovered, overridden };
}
