import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings } from './settings';

describe('settings', () => {
  it('falls back to defaults for missing or invalid values', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ alertDelaySec: 'soon', sound: 'yes' })).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps numbers into range and drops unknown metrics', () => {
    const s = sanitizeSettings({
      alertDelaySec: 999,
      sensitivity: 0,
      disabledMetrics: ['lean', 'nonsense'],
    });
    expect(s.alertDelaySec).toBe(60);
    expect(s.sensitivity).toBe(0.5);
    expect(s.disabledMetrics).toEqual(['lean']);
  });

  it('keeps valid calibration choices and rejects unknown ones', () => {
    expect(sanitizeSettings({ calibrationMode: 'auto', setup: 'laptop' })).toMatchObject({
      calibrationMode: 'auto',
      setup: 'laptop',
    });
    expect(sanitizeSettings({ calibrationMode: 'fast', setup: 'couch' })).toMatchObject({
      calibrationMode: 'manual',
      setup: 'desk',
    });
  });

  it('keeps a known sound and a volume in range', () => {
    expect(sanitizeSettings({ soundId: 'bell', volume: 72.4 })).toMatchObject({
      soundId: 'bell',
      volume: 72,
    });
    // A sound removed in a later version, or a hand-edited value.
    expect(sanitizeSettings({ soundId: 'kazoo', volume: 400 })).toMatchObject({
      soundId: 'chime',
      volume: 100,
    });
  });

  it('round-trips through storage and survives corrupted JSON', () => {
    localStorage.clear();
    saveSettings({ ...DEFAULT_SETTINGS, alertDelaySec: 12 });
    expect(loadSettings().alertDelaySec).toBe(12);
    localStorage.setItem('anti-sloucher:settings:v1', '{oops');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
