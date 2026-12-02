import type { Calibration } from '../domain/calibration';
import { METRIC_INFO } from '../domain/metrics';

export interface CalibrationStore {
  load(): Calibration | null;
  save(calibration: Calibration): void;
  clear(): void;
}

const isNumberMap = (m: unknown) =>
  typeof m === 'object' &&
  m !== null &&
  Object.entries(m).every(
    ([k, n]) => k in METRIC_INFO && typeof n === 'number' && Number.isFinite(n),
  );

const isSeries = (s: unknown) => Array.isArray(s) && s.every(isNumberMap);

function isCorrection(value: unknown) {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    (c.kind === 'false-alarm' || c.kind === 'missed-slouch') &&
    typeof c.at === 'number' &&
    isSeries(c.frames)
  );
}

function isCalibration(value: unknown): value is Calibration {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const samples = v.samples as Record<string, unknown> | null | undefined;
  return (
    isNumberMap(v.baseline) &&
    isNumberMap(v.thresholds) &&
    Array.isArray(v.rejected) &&
    (v.quality === 'good' || v.quality === 'weak') &&
    typeof v.createdAt === 'number' &&
    typeof v.headOnly === 'boolean' &&
    typeof samples === 'object' &&
    samples !== null &&
    isSeries(samples.good) &&
    isSeries(samples.natural) &&
    isSeries(samples.slouch) &&
    Array.isArray(v.corrections) &&
    v.corrections.every(isCorrection)
  );
}

/**
 * Bump the key when the calibration format or metric meanings change.
 * v2: keeps the calibration recordings and correction clips, so feedback can re-learn.
 * The prefix is the app's first name (Anti-Sloucher), kept so saved calibrations survive the
 * rename to ChinUp.
 */
export function createLocalCalibrationStore(
  key = 'anti-sloucher:calibration:v2',
  storage: Storage = window.localStorage,
): CalibrationStore {
  return {
    load() {
      try {
        const parsed: unknown = JSON.parse(storage.getItem(key) ?? 'null');
        return isCalibration(parsed) ? parsed : null; // never trust stored data
      } catch {
        return null;
      }
    },
    save: (calibration) => storage.setItem(key, JSON.stringify(calibration)),
    clear: () => storage.removeItem(key),
  };
}
