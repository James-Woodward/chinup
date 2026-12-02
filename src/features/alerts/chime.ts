import { FADE_TO, type Note, SOUNDS, type SoundId, volumeToGain } from './sounds';

let audio: AudioContext | null = null;

/** Must run inside a user gesture (a click) so the browser allows sound later, even in the background. */
export function unlockAudio() {
  audio ??= new AudioContext();
  void audio.resume();
}

/** Play one of the alert sounds. `volume`: 0–100, as on the slider. */
export function playSound(id: SoundId, volume: number) {
  const ctx = audio;
  const peak = volumeToGain(volume);
  if (!ctx || peak === 0) return;
  const t = ctx.currentTime;
  const notes: readonly Note[] = SOUNDS[id].notes;
  for (const note of notes) {
    const start = t + note.at;
    const end = start + note.dur;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.wave;
    osc.frequency.setValueAtTime(note.freq, start);
    if (note.slideTo) osc.frequency.exponentialRampToValueAtTime(note.slideTo, end);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak * note.gain, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(peak * note.gain * FADE_TO, end);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.05);
  }
}
