import { decideAlert } from './alertPolicy';
import type { Calibration } from './calibration';
import type { Framing, MetricName, Metrics } from './metrics';
import { SMOOTHING, ema, scoreMetrics } from './scoring';

/**
 * The live posture monitor as a pure state machine: `step(state, frame) → { state, alert }`.
 * Every timing rule lives here, so all of it is testable without a camera or a clock.
 */

export type MonitorStatus = 'no-person' | 'too-dark' | 'paused' | 'good' | 'drifting' | 'slouching';

export interface MonitorSettings {
  /** How long a slouch must be held before alerting. */
  alertDelayMs: number;
  /** > 1 is stricter, < 1 more relaxed. */
  sensitivity: number;
  /** Metrics the user switched off. */
  disabled: ReadonlySet<MetricName>;
}

/** One processed camera frame. `metrics` is null when no person was detected. */
export interface Frame {
  now: number;
  metrics: Metrics | null;
  framing: Framing | null;
  /** Average brightness, 0–255. */
  brightness: number;
}

export interface MonitorState {
  status: MonitorStatus;
  smoothed: Metrics;
  scores: Partial<Record<MetricName, number>>;
  /** The metric most past its threshold right now. */
  worst: MetricName | null;
  badSince: number | null;
  episodeAlerted: boolean;
  lastAlertAt: number;
  lastPersonAt: number;
  pausedUntil: number;
}

export type AlertKind = 'alert' | 'reminder';

export const NO_PERSON_AFTER_MS = 2000;
/** Keep pausing briefly after a hand drops, while the landmarks settle back. */
export const HAND_SETTLE_MS = 800;
export const TOO_DARK_BELOW = 30;

export const initialMonitorState = (): MonitorState => ({
  status: 'good',
  smoothed: {},
  scores: {},
  worst: null,
  badSince: null,
  episodeAlerted: false,
  lastAlertAt: -Infinity,
  lastPersonAt: -Infinity,
  pausedUntil: -Infinity,
});

export function activeMetrics(
  calibration: Calibration,
  disabled: ReadonlySet<MetricName>,
): Set<MetricName> {
  return new Set(
    (Object.keys(calibration.thresholds) as MetricName[]).filter((n) => !disabled.has(n)),
  );
}

export function step(
  state: MonitorState,
  frame: Frame,
  calibration: Calibration,
  settings: MonitorSettings,
): { state: MonitorState; alert: AlertKind | null } {
  const { now } = frame;
  const unchanged = { state, alert: null };

  if (!frame.metrics) {
    if (now - state.lastPersonAt <= NO_PERSON_AFTER_MS) return unchanged; // brief dropout: hold
    const status = frame.brightness < TOO_DARK_BELOW ? 'too-dark' : 'no-person';
    return { state: { ...state, status, badSince: null, worst: null }, alert: null };
  }

  const pausedUntil = frame.framing?.handNearFace ? now + HAND_SETTLE_MS : state.pausedUntil;
  if (now < pausedUntil) {
    // Covered points jump around: keep them out of the smoothed values and don't count the time.
    return {
      state: {
        ...state,
        status: 'paused',
        pausedUntil,
        lastPersonAt: now,
        badSince: null,
        worst: null,
      },
      alert: null,
    };
  }

  const smoothed = ema(state.smoothed, frame.metrics, SMOOTHING);
  const active = activeMetrics(calibration, settings.disabled);
  const { score, worst, perMetric } = scoreMetrics(
    smoothed,
    calibration.baseline,
    settings.sensitivity,
    active,
    calibration.thresholds,
  );
  const base = { ...state, smoothed, scores: perMetric, lastPersonAt: now, pausedUntil };

  if (score < 1 || !worst) {
    return { state: { ...base, status: 'good', badSince: null, worst: null }, alert: null };
  }

  const isNewEpisode = state.badSince === null;
  const badSince = isNewEpisode ? now : state.badSince!;
  const episodeAlerted = isNewEpisode ? false : state.episodeAlerted;
  if (now - badSince < settings.alertDelayMs) {
    return { state: { ...base, status: 'drifting', badSince, episodeAlerted, worst }, alert: null };
  }

  const alert = decideAlert({ episodeAlerted, lastAlertAt: state.lastAlertAt }, now);
  return {
    state: {
      ...base,
      status: 'slouching',
      worst,
      badSince,
      episodeAlerted: episodeAlerted || alert !== null,
      lastAlertAt: alert ? now : state.lastAlertAt,
    },
    alert,
  };
}
