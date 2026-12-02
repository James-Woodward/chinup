/**
 * Synthetic MediaPipe-style landmarks for tests. Coordinates are normalised (0–1) like the
 * real model output; scenarios mirror real webcam tests from the prototype.
 */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export const W = 640;
export const H = 480;

type Lm = NormalizedLandmark & { visibility: number };

export const blank = (): Lm[] =>
  Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
export const at = (x: number, y: number, z = 0): Lm => ({ x, y, z, visibility: 0.99 });

/**
 * Front camera. `forward` = metres the head moves toward the camera, which in the image only
 * makes the face look bigger. Includes 3D "world" landmarks (metres, y down, -z = toward camera).
 */
export function frontPose(forward = 0) {
  const img = blank();
  const world = blank();
  const halfFace = 0.06 * (1 + forward * 1.6);
  img[0] = at(0.5, 0.3);
  img[3] = at(0.5 + halfFace * 0.6, 0.28);
  img[6] = at(0.5 - halfFace * 0.6, 0.28);
  img[7] = at(0.5 + halfFace, 0.3);
  img[8] = at(0.5 - halfFace, 0.3);
  img[11] = at(0.64, 0.55);
  img[12] = at(0.36, 0.55);
  world[7] = at(0.07, -0.55, -forward);
  world[8] = at(-0.07, -0.55, -forward);
  world[11] = at(0.18, -0.4, 0);
  world[12] = at(-0.18, -0.4, 0);
  return { img, world };
}

/** Scale every image point around the centre: the whole upper body leaning toward the camera. */
export function leanIn(pose: { img: Lm[] }, k: number): Lm[] {
  return pose.img.map((l) => ({ ...l, x: 0.5 + (l.x - 0.5) * k, y: 0.5 + (l.y - 0.5) * k }));
}

/** Deterministic noise in [-1, 1]. */
export function noise(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

/**
 * Camera high above the head looking down (real user setup): eyes reliable, ears hidden and
 * guessed (very jumpy), shoulders squashed under the face (jumpy).
 * `drop` moves the face down the frame, `closer` scales it up.
 */
export function topDownPose(drop: number, closer: number, rand: () => number): Lm[] {
  const lm = blank();
  const j = (x: number, y: number, jitter: number) => at(x + jitter * rand(), y + jitter * rand());
  const cy = 0.35 + drop;
  const s = 1 + closer;
  lm[0] = j(0.5, cy + 0.06 * s, 0.002);
  lm[3] = j(0.5 + 0.07 * s, cy, 0.002);
  lm[6] = j(0.5 - 0.07 * s, cy, 0.002);
  lm[7] = j(0.6, cy - 0.02, 0.04);
  lm[8] = j(0.4, cy - 0.02, 0.04);
  lm[11] = j(0.68, 0.5, 0.03);
  lm[12] = j(0.32, 0.5, 0.03);
  return lm;
}

/** A hand as MediaPipe Hand Landmarker reports it: 21 points clustered around (x, y). */
export function hand(x: number, y: number): NormalizedLandmark[] {
  return Array.from({ length: 21 }, (_, i) => {
    const angle = (i / 21) * Math.PI * 2;
    return { x: x + 0.04 * Math.cos(angle), y: y + 0.04 * Math.sin(angle), z: 0, visibility: 0 };
  });
}

/**
 * Side camera, head only, shoulders out of the picture (real user setup). The pose model
 * invents "ears" on the cheek and "shoulders" on the jaw that move with the head and jitter.
 * `forward` moves the head toward the screen (+x), `drop` moves it down.
 */
export function sideHeadPose(forward: number, drop: number, rand: () => number): Lm[] {
  const lm = blank();
  const j = (x: number, y: number, jitter: number) =>
    at(x + forward + jitter * rand(), y + drop + jitter * rand());
  lm[0] = j(0.61, 0.58, 0.003); // nose
  lm[3] = j(0.55, 0.5, 0.003); // eyes overlap in profile
  lm[6] = j(0.57, 0.5, 0.003);
  lm[7] = j(0.44, 0.51, 0.03); // guessed ears
  lm[8] = j(0.5, 0.51, 0.03);
  lm[11] = j(0.25, 0.86, 0.04); // guessed shoulders
  lm[12] = j(0.46, 0.85, 0.04);
  return lm;
}
