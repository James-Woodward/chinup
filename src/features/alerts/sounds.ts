/**
 * The alert sounds, described as notes and synthesized on the fly with the Web Audio API:
 * nothing to download, and a new sound is just a new entry here.
 */

export interface Note {
  /** Pitch in Hz. */
  freq: number;
  /** Glide to this pitch over the note (a "drop" or "boop"). */
  slideTo?: number;
  /** Seconds from the start of the sound. */
  at: number;
  /** Seconds until the note has faded out. */
  dur: number;
  wave: OscillatorType;
  /** Loudness, 0–1. Notes sounding at the same moment add up to at most 1, so nothing clips. */
  gain: number;
}

/** Each note fades (exponentially) to this fraction of its loudness by the end of `dur`. */
export const FADE_TO = 0.0001;

export interface SoundDef {
  label: string;
  notes: readonly Note[];
}

const sine = (freq: number, at: number, dur: number, gain = 1): Note => ({
  freq,
  at,
  dur,
  gain,
  wave: 'sine',
});

export const SOUNDS = {
  chime: { label: 'Soft chime', notes: [sine(523.25, 0, 0.5, 0.95), sine(783.99, 0.2, 0.5, 0.95)] },
  bell: {
    label: 'Bell',
    // A bell's overtones aren't whole multiples of the base note: that's what makes it a bell.
    notes: [
      sine(659.25, 0, 1.6, 0.6),
      sine(659.25 * 2.76, 0, 0.9, 0.25),
      sine(659.25 * 5.4, 0, 0.4, 0.1),
    ],
  },
  marimba: {
    label: 'Wood (marimba)',
    notes: [
      { freq: 587.33, at: 0, dur: 0.3, wave: 'triangle', gain: 0.9 },
      { freq: 880, at: 0.14, dur: 0.35, wave: 'triangle', gain: 0.9 },
    ],
  },
  rise: {
    label: 'Rising tones',
    notes: [
      sine(523.25, 0, 0.3, 0.8),
      sine(659.25, 0.12, 0.3, 0.8),
      sine(783.99, 0.24, 0.3, 0.8),
      sine(1046.5, 0.36, 0.5, 0.8),
    ],
  },
  droplet: {
    label: 'Water drop',
    notes: [{ freq: 500, slideTo: 1400, at: 0, dur: 0.18, wave: 'sine', gain: 1 }],
  },
  ping: { label: 'Ping', notes: [sine(1318.5, 0, 0.35, 0.7)] },
  pulse: {
    label: 'Low pulse (gentle)',
    notes: [
      { freq: 220, at: 0, dur: 0.22, wave: 'triangle', gain: 1 },
      { freq: 220, at: 0.3, dur: 0.22, wave: 'triangle', gain: 1 },
    ],
  },
} as const satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
export const isSoundId = (v: unknown): v is SoundId =>
  typeof v === 'string' && Object.hasOwn(SOUNDS, v);

/**
 * Volume slider (0–100) → peak loudness (0–1). Squared, because hearing is roughly logarithmic:
 * a straight line would make the bottom half of the slider barely matter. 50 matches the
 * original chime.
 */
export const volumeToGain = (volume: number) => (Math.min(100, Math.max(0, volume)) / 100) ** 2;
