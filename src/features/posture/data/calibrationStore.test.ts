import { describe, expect, it } from 'vitest';
import type { Calibration } from '../domain/calibration';
import { createLocalCalibrationStore } from './calibrationStore';

const saved: Calibration = {
  baseline: { lean: 1 },
  thresholds: { lean: 0.1 },
  rejected: [],
  quality: 'good',
  createdAt: 1,
  headOnly: true,
  samples: { good: [{ lean: 1 }], natural: [{ lean: 1.01 }], slouch: [{ lean: 1.2 }] },
  corrections: [{ kind: 'missed-slouch', at: 2, frames: [{ faceForward: 0.6 }] }],
};

function load(value: unknown) {
  localStorage.setItem('test:cal', JSON.stringify(value));
  return createLocalCalibrationStore('test:cal').load();
}

describe('createLocalCalibrationStore', () => {
  it('round-trips a calibration with its recordings and corrections', () => {
    const store = createLocalCalibrationStore('test:cal');
    store.save(saved);
    expect(store.load()).toEqual(saved);
  });

  it('rejects corrupted data instead of trusting it', () => {
    expect(load({ ...saved, headOnly: 'yes' })).toBeNull();
    expect(load({ ...saved, corrections: [{ kind: 'oops', at: 1, frames: [] }] })).toBeNull();
    expect(load({ ...saved, samples: { ...saved.samples, natural: [{ lean: 'x' }] } })).toBeNull();
    const { samples: _, ...withoutSamples } = saved; // a v1-style calibration
    expect(load(withoutSamples)).toBeNull();
    localStorage.setItem('test:cal', '{not json');
    expect(createLocalCalibrationStore('test:cal').load()).toBeNull();
  });
});
