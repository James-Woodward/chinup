import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

/**
 * One Euro filter (Casiez et al., CHI 2012) for pose landmarks.
 *
 * A low-pass filter whose cutoff rises with speed: while the person sits still it smooths
 * hard (the pose model's frame-to-frame jitter disappears), and when they really move the
 * cutoff opens up so the points keep up. A plain moving average can only trade one for the other.
 */
export interface OneEuroOptions {
  /** Cutoff (Hz) when still. Lower = steadier but laggier. */
  minCutoff: number;
  /** How fast the cutoff rises with speed (per frame-width/second). Higher = less lag on moves. */
  beta: number;
  /** Cutoff (Hz) for the speed estimate itself. */
  dCutoff: number;
}

/**
 * Tuned for normalised (0–1) coordinates at the app's 10 fps: cuts jitter's standard deviation
 * by about two thirds, and still covers ~94% of a real move within half a second (alerts wait
 * 3 s anyway). See landmarkFilter.test.ts.
 */
export const DEFAULT_ONE_EURO: OneEuroOptions = { minCutoff: 0.3, beta: 2, dCutoff: 1 };

const alpha = (cutoffHz: number, dtSec: number) => {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
};

interface Channel {
  value: number;
  speed: number;
}

function step(c: Channel, raw: number, dt: number, o: OneEuroOptions): Channel {
  const speed = c.speed + alpha(o.dCutoff, dt) * ((raw - c.value) / dt - c.speed);
  const cutoff = o.minCutoff + o.beta * Math.abs(speed);
  return { value: c.value + alpha(cutoff, dt) * (raw - c.value), speed };
}

export interface LandmarkFilter {
  /** Smooths x, y and z of every landmark. `tSec` must increase between calls. */
  filter(landmarks: readonly NormalizedLandmark[], tSec: number): NormalizedLandmark[];
  /** Forget the history, e.g. after the person was out of view. */
  reset(): void;
}

export function createLandmarkFilter(options: OneEuroOptions = DEFAULT_ONE_EURO): LandmarkFilter {
  let last: { t: number; channels: Channel[][] } | null = null;

  return {
    filter(landmarks, tSec) {
      const dt = last ? tSec - last.t : 0;
      const prev = last && dt > 0 && last.channels.length === landmarks.length ? last : null;
      const channels = landmarks.map((l, i) =>
        [l.x, l.y, l.z].map((raw, k) => {
          const c = prev?.channels[i]?.[k];
          return c ? step(c, raw, dt, options) : { value: raw, speed: 0 };
        }),
      );
      last = { t: tSec, channels };
      return landmarks.map((l, i) => {
        const [x, y, z] = channels[i]!;
        return { ...l, x: x!.value, y: y!.value, z: z!.value };
      });
    },
    reset() {
      last = null;
    },
  };
}
