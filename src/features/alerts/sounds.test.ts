import { describe, expect, it } from 'vitest';
import { FADE_TO, isSoundId, type Note, SOUND_IDS, SOUNDS, volumeToGain } from './sounds';

/** How loud a note still is `t` seconds into the sound (it fades exponentially). */
const levelAt = (n: Note, t: number) =>
  t < n.at || t >= n.at + n.dur ? 0 : n.gain * FADE_TO ** ((t - n.at) / n.dur);

describe('alert sounds', () => {
  it.each(SOUND_IDS)('%s is short, audible and never too loud when notes overlap', (id) => {
    const { notes } = SOUNDS[id];
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      expect(note.freq).toBeGreaterThan(100);
      expect(note.dur).toBeGreaterThan(0);
      expect(note.at + note.dur).toBeLessThanOrEqual(2); // an alert, not a song
      // Everything sounding when this note starts adds up to at most full volume (no clipping).
      const total = notes.reduce((sum, n) => sum + levelAt(n, note.at), 0);
      expect(total).toBeLessThanOrEqual(1);
    }
  });

  it('has distinct names for the picker', () => {
    const labels = SOUND_IDS.map((id) => SOUNDS[id].label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('recognises sound ids, including after a sound is removed', () => {
    expect(isSoundId('bell')).toBe(true);
    expect(isSoundId('kazoo')).toBe(false);
    expect(isSoundId('toString')).toBe(false);
  });

  it('maps the volume slider on a curve, matching the original chime at 50', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(50)).toBe(0.25);
    expect(volumeToGain(100)).toBe(1);
    expect(volumeToGain(150)).toBe(1);
    expect(volumeToGain(25)).toBeLessThan(volumeToGain(50) / 2);
  });
});
