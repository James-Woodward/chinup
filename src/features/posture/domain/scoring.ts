import {
  DEFAULT_ENABLED,
  METRIC_INFO,
  METRIC_NAMES,
  type MetricName,
  type Metrics,
} from './metrics';

/**
 * How far `value` has moved from `baseline` in the "bad posture" direction, in the
 * metric's own units (a fraction for ratio metrics, degrees for angles). Negative = better.
 */
export function deviation(name: MetricName, value: number, baseline: number): number {
  switch (METRIC_INFO[name].kind) {
    case 'up':
      return value - baseline;
    case 'abs':
      return Math.abs(value - baseline);
    case 'ratioDown':
      return 1 - value / baseline;
    case 'ratioUp':
      return value / baseline - 1;
  }
}

/** Per-metric alert thresholds, in the same units as `deviation`. */
export type Thresholds = Partial<Record<MetricName, number>>;

/** 0 = at baseline, ≥1 = past the threshold. `sensitivity` > 1 makes it stricter. */
export function metricScore(
  name: MetricName,
  value: number,
  baseline: number,
  sensitivity: number,
  threshold: number = METRIC_INFO[name].limit,
) {
  return Math.max(0, deviation(name, value, baseline)) / (threshold / sensitivity);
}

export function scoreMetrics(
  current: Metrics,
  baseline: Metrics,
  sensitivity: number,
  enabled: ReadonlySet<MetricName> = DEFAULT_ENABLED,
  thresholds: Thresholds = {},
) {
  let score = 0;
  let worst: MetricName | null = null;
  const perMetric: Partial<Record<MetricName, number>> = {};
  for (const name of METRIC_NAMES) {
    const v = current[name];
    const b = baseline[name];
    if (v === undefined || b === undefined) continue;
    const s = metricScore(name, v, b, sensitivity, thresholds[name]);
    perMetric[name] = s;
    if (enabled.has(name) && s > score) {
      score = s;
      worst = name;
    }
  }
  return { score, worst, perMetric };
}

/** Smoothing factor used live and when learning, so both see the same signal. */
export const SMOOTHING = 0.3;

export function ema(prev: Metrics, next: Metrics, alpha: number): Metrics {
  const out: Metrics = {};
  for (const name of METRIC_NAMES) {
    const n = next[name];
    if (n === undefined) continue;
    const p = prev[name];
    out[name] = p === undefined ? n : p + alpha * (n - p);
  }
  return out;
}

export function medianBaseline(samples: readonly Metrics[]): Metrics {
  const out: Metrics = {};
  for (const name of METRIC_NAMES) {
    const values = samples.map((s) => s[name]).filter((v): v is number => v !== undefined);
    if (values.length === 0 || values.length < samples.length * 0.5) continue; // not reliably visible
    values.sort((a, b) => a - b);
    out[name] = values[Math.floor(values.length / 2)]!;
  }
  return out;
}
