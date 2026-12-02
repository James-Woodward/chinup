import { isSoundId, type SoundId } from '../alerts/sounds';
import type { CalibrationMode, CameraSetup } from '../posture/domain/calibration';
import { DEFAULT_ENABLED, METRIC_NAMES, type MetricName } from '../posture/domain/metrics';

export interface Settings {
  /** Seconds a slouch must be held before alerting. */
  alertDelaySec: number;
  /** 0.5 (relaxed) – 2 (strict). */
  sensitivity: number;
  sound: boolean;
  soundId: SoundId;
  /** 0–100, as on the slider. */
  volume: number;
  /** Metrics switched off by the user (developer view). */
  disabledMetrics: MetricName[];
  /** Show the developer view with live metrics. */
  developer: boolean;
  /** Calibration: step by step (Next buttons) or automatic (timers). */
  calibrationMode: CalibrationMode;
  setup: CameraSetup;
}

export const DEFAULT_SETTINGS: Settings = {
  alertDelaySec: 3,
  sensitivity: 1,
  sound: true,
  soundId: 'chime',
  volume: 50,
  disabledMetrics: METRIC_NAMES.filter((n) => !DEFAULT_ENABLED.has(n)),
  developer: false,
  calibrationMode: 'manual',
  setup: 'desk',
};

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;

/** Accept anything (e.g. old or hand-edited storage) and return valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    alertDelaySec: clamp(v.alertDelaySec, 1, 60, DEFAULT_SETTINGS.alertDelaySec),
    sensitivity: clamp(v.sensitivity, 0.5, 2, DEFAULT_SETTINGS.sensitivity),
    sound: typeof v.sound === 'boolean' ? v.sound : DEFAULT_SETTINGS.sound,
    soundId: isSoundId(v.soundId) ? v.soundId : DEFAULT_SETTINGS.soundId,
    volume: Math.round(clamp(v.volume, 0, 100, DEFAULT_SETTINGS.volume)),
    disabledMetrics: Array.isArray(v.disabledMetrics)
      ? v.disabledMetrics.filter((m): m is MetricName => METRIC_NAMES.includes(m as MetricName))
      : DEFAULT_SETTINGS.disabledMetrics,
    developer: typeof v.developer === 'boolean' ? v.developer : DEFAULT_SETTINGS.developer,
    calibrationMode:
      v.calibrationMode === 'auto' || v.calibrationMode === 'manual'
        ? v.calibrationMode
        : DEFAULT_SETTINGS.calibrationMode,
    setup: v.setup === 'desk' || v.setup === 'laptop' ? v.setup : DEFAULT_SETTINGS.setup,
  };
}

// Prefix from the app's first name (Anti-Sloucher), kept so saved settings survive the rename.
const KEY = 'anti-sloucher:settings:v1';

export function loadSettings(storage: Storage = window.localStorage): Settings {
  try {
    return sanitizeSettings(JSON.parse(storage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings, storage: Storage = window.localStorage) {
  storage.setItem(KEY, JSON.stringify(settings));
}
