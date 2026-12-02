import type { Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision';

/**
 * Posture metrics designed to work from any camera angle by comparing against
 * the user's own calibrated baseline rather than absolute "correct" values.
 *
 * Two families:
 * - 2D metrics from the image (precise, but blind to movement toward the camera)
 * - depth metrics: a face-vs-shoulder size ratio, plus MediaPipe's estimated 3D
 *   "world" skeleton (in metres), which sees forward movement from any angle.
 */
export type MetricName =
  | 'faceLow'
  | 'faceForward'
  | 'headPitch'
  | 'faceSizeEyes'
  | 'headTilt'
  | 'lean'
  | 'headForwardEyes'
  | 'headForward'
  | 'neck3d'
  | 'neckAngle'
  | 'headHeight'
  | 'closeness'
  | 'shoulderRound3d'
  | 'shoulderTilt'
  | 'torso3d'
  | 'torsoAngle';
export type Metrics = Partial<Record<MetricName, number>>;
export type View = 'front' | 'angled' | 'side' | 'unknown';

type Kind = 'up' | 'abs' | 'ratioDown' | 'ratioUp';

export interface MetricInfo {
  label: string;
  kind: Kind;
  limit: number;
  advice: string;
  unit: string;
  depth: boolean;
  /** Off by default when real-webcam testing showed it doesn't track reliably. */
  defaultOff?: boolean;
  /**
   * Uses the shoulder points. When the shoulders are out of the picture the pose model invents
   * them (on the jaw, say), so these are left out in head-only mode.
   */
  needsShoulders?: boolean;
}

export const METRIC_INFO: Record<MetricName, MetricInfo> = {
  // Face-only metrics: eyes and nose are found reliably from almost any camera angle,
  // including high above the head, where ears are hidden and shoulders are squashed.
  faceLow: {
    label: 'Face lower in frame (eyes)',
    kind: 'up',
    limit: 0.04, // fraction of frame height
    advice: 'Sit up tall and lift your head.',
    unit: '×height',
    depth: false,
  },
  // From the side, a forward head moves *across* the picture, which nothing else here measures.
  // Direction depends on which side the camera is on, so any shift counts; calibration learns
  // whether it means "slouch" in this setup or is just normal movement (e.g. from the front).
  faceForward: {
    label: 'Head shifted across frame (side view)',
    kind: 'abs',
    limit: 0.04, // fraction of frame width
    advice: 'Bring your head back over your shoulders.',
    unit: '×width',
    depth: false,
  },
  // Angle of the eyes-to-nose line. Works in profile, where eye spacing (headTilt) collapses.
  headPitch: {
    label: 'Head angle (eyes to nose)',
    kind: 'abs',
    limit: 8,
    advice: 'Level your head and look straight ahead.',
    unit: '°',
    depth: false,
  },
  faceSizeEyes: {
    label: 'Distance to screen (eye spacing)',
    kind: 'ratioUp',
    limit: 0.06,
    advice: 'Lean back, away from the screen.',
    unit: 'px',
    depth: true,
  },
  headTilt: {
    label: 'Head tilt (nose vs eyes)',
    kind: 'abs',
    limit: 0.15, // in eye-spacings
    advice: 'Level your head and look straight ahead.',
    unit: '×eyes',
    depth: false,
  },
  // Tuned from a real front-camera test: leaning in grew face +8.2% and shoulders +7.1%.
  lean: {
    needsShoulders: true,
    label: 'Leaning toward screen (face + shoulders)',
    kind: 'ratioUp',
    limit: 0.05,
    advice: 'Sit back. Bring your head and shoulders away from the screen.',
    unit: 'px',
    depth: true,
  },
  headForwardEyes: {
    needsShoulders: true,
    label: 'Head forward (eyes vs shoulders)',
    kind: 'ratioUp',
    limit: 0.07,
    advice: 'Pull your head back so your ears are over your shoulders.',
    unit: '×',
    depth: true,
  },
  headForward: {
    needsShoulders: true,
    label: 'Head forward (ears vs shoulders)',
    kind: 'ratioUp',
    limit: 0.07,
    advice: 'Pull your head back so your ears are over your shoulders.',
    unit: '×',
    depth: true,
  },
  neck3d: {
    needsShoulders: true,
    label: 'Neck angle, 3D',
    kind: 'up',
    limit: 9,
    advice: 'Tuck your chin slightly and bring your head back.',
    unit: '°',
    depth: true,
    defaultOff: true, // moved the wrong way (−2°) in the real forward-lean test
  },
  neckAngle: {
    needsShoulders: true,
    label: 'Neck angle, 2D',
    kind: 'up',
    limit: 10,
    advice: 'Bring your head back over your shoulders.',
    unit: '°',
    depth: false,
  },
  headHeight: {
    needsShoulders: true,
    label: 'Head height above shoulders',
    kind: 'ratioDown',
    limit: 0.12,
    advice: 'Sit tall and lift your chest.',
    unit: '×face',
    depth: false,
  },
  closeness: {
    label: 'Distance to screen (face size)',
    kind: 'ratioUp',
    limit: 0.06,
    advice: 'Lean back, away from the screen.',
    unit: 'px',
    depth: true,
  },
  shoulderRound3d: {
    needsShoulders: true,
    label: 'Shoulders rounding, 3D',
    kind: 'ratioDown',
    limit: 0.07,
    advice: 'Roll your shoulders back and down.',
    unit: 'm',
    depth: true,
  },
  shoulderTilt: {
    needsShoulders: true,
    label: 'Shoulder tilt',
    kind: 'abs',
    limit: 7,
    advice: 'Level your shoulders.',
    unit: '°',
    depth: false,
  },
  torso3d: {
    needsShoulders: true,
    label: 'Upper-body lean, 3D',
    kind: 'up',
    limit: 10,
    advice: 'Sit back against your chair.',
    unit: '°',
    depth: true,
  },
  torsoAngle: {
    needsShoulders: true,
    label: 'Torso lean, 2D',
    kind: 'abs',
    limit: 10,
    advice: 'Sit back against your chair.',
    unit: '°',
    depth: false,
  },
};

export const METRIC_NAMES = Object.keys(METRIC_INFO) as MetricName[];
/** Measurements that work from the face alone, for head-only mode. */
export const HEAD_ONLY_METRICS: ReadonlySet<MetricName> = new Set(
  METRIC_NAMES.filter((n) => !METRIC_INFO[n].needsShoulders),
);

export const DEFAULT_ENABLED: ReadonlySet<MetricName> = new Set(
  METRIC_NAMES.filter((n) => !METRIC_INFO[n].defaultOff),
);

const VISIBLE = 0.5;

interface Point {
  x: number;
  y: number;
  v: number;
}
interface Point3 {
  x: number;
  y: number;
  z: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  v: Math.min(a.v, b.v),
});
const mid3 = (a: Point3, b: Point3): Point3 => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: (a.z + b.z) / 2,
});
const deg = (rad: number) => (rad * 180) / Math.PI;
/** Angle of the segment from `lower` up to `upper`, measured from vertical, in degrees (2D image). */
const fromVertical = (upper: Point, lower: Point) =>
  deg(Math.atan2(Math.abs(upper.x - lower.x), Math.max(lower.y - upper.y, 1e-6)));
/** Angle of the 3D segment from `lower` up to `upper`, from vertical in any direction. y points down. */
const fromVertical3d = (upper: Point3, lower: Point3) => {
  const dx = upper.x - lower.x;
  const dy = lower.y - upper.y; // positive = upper is above lower
  const dz = upper.z - lower.z;
  const len = Math.hypot(dx, dy, dz);
  return len < 1e-6 ? 0 : deg(Math.acos(Math.min(1, Math.max(-1, dy / len))));
};

export const LM = {
  nose: 0,
  leftEyeOuter: 3,
  rightEyeOuter: 6,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
} as const;

export interface Framing {
  head: boolean;
  shoulders: boolean;
  hips: boolean;
  /** A hand is on or near the face, so face points can't be trusted. */
  handNearFace: boolean;
  /** A shoulder sits on the edge of the picture, so the model is guessing where it is. */
  shouldersAtEdge: boolean;
}

/** Points closer than this (fraction of the frame) to an edge are probably cut off and guessed. */
const EDGE = 0.03;

/** Nose, eyes, ears and mouth corners. */
const FACE_POINTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** A visible point on (or past) the edge of the picture: probably cut off and guessed. */
const atEdge = (l: NormalizedLandmark | undefined) =>
  !!l && l.visibility >= VISIBLE && (l.y > 1 - EDGE || l.x < EDGE || l.x > 1 - EDGE);

function boundingBox(points: readonly { x: number; y: number }[]) {
  if (points.length === 0) return null;
  const xs = points.map((pt) => pt.x);
  const ys = points.map((pt) => pt.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function computeMetrics(
  landmarks: readonly NormalizedLandmark[],
  world: readonly Landmark[] | undefined,
  width: number,
  height: number,
  /** From a dedicated hand model (21 points per hand seen), not the pose model's guesses. */
  hands: readonly (readonly NormalizedLandmark[])[] = [],
): { metrics: Metrics; view: View; framing: Framing } {
  const p = (i: number): Point | null => {
    const l = landmarks[i];
    return l && l.visibility >= VISIBLE
      ? { x: l.x * width, y: l.y * height, v: l.visibility }
      : null;
  };
  const nose = p(LM.nose);
  const ears = [p(LM.leftEar), p(LM.rightEar)] as const;
  const shoulders = [p(LM.leftShoulder), p(LM.rightShoulder)] as const;
  const hips = [p(LM.leftHip), p(LM.rightHip)] as const;
  const metrics: Metrics = {};

  // Face size: a scale reference that shrinks/grows with distance to the camera.
  let faceSize: number | null = null;
  if (ears[0] && ears[1]) faceSize = dist(ears[0], ears[1]);
  else if (nose && (ears[0] ?? ears[1])) faceSize = 2 * dist(nose, (ears[0] ?? ears[1])!);

  const earMid = ears[0] && ears[1] ? mid(ears[0], ears[1]) : (ears[0] ?? ears[1]);
  const shoulderMid =
    shoulders[0] && shoulders[1] ? mid(shoulders[0], shoulders[1]) : (shoulders[0] ?? shoulders[1]);
  const shoulderWidth = shoulders[0] && shoulders[1] ? dist(shoulders[0], shoulders[1]) : 0;

  // ---- 2D metrics ----
  // Neck angle: use the side where both ear and shoulder are most visible.
  const sides = [0, 1]
    .map((i) => ({ ear: ears[i], sh: shoulders[i] }))
    .filter((s): s is { ear: Point; sh: Point } => !!s.ear && !!s.sh)
    .toSorted((a, b) => b.ear.v + b.sh.v - (a.ear.v + a.sh.v));
  if (sides[0]) metrics.neckAngle = fromVertical(sides[0].ear, sides[0].sh);

  if (faceSize && faceSize > 1) {
    metrics.closeness = faceSize;
    if (earMid && shoulderMid) metrics.headHeight = (shoulderMid.y - earMid.y) / faceSize;
  }

  if (shoulders[0] && shoulders[1] && faceSize && shoulderWidth > 1.2 * faceSize) {
    const [l, r] = shoulders;
    const a = deg(Math.atan2(r.y - l.y, r.x - l.x));
    // Normalise to [-90, 90] so mirroring doesn't flip the sign by 180°.
    metrics.shoulderTilt = a > 90 ? a - 180 : a < -90 ? a + 180 : a;
  }

  const hipMid = hips[0] && hips[1] ? mid(hips[0], hips[1]) : (hips[0] ?? hips[1]);
  if (hipMid && shoulderMid) metrics.torsoAngle = fromVertical(shoulderMid, hipMid);

  // ---- depth metrics ----
  // Head moving toward the camera grows the face but not the shoulders,
  // so this ratio isolates "head forward" from leaning the whole body.
  if (faceSize && shoulderWidth > faceSize) metrics.headForward = faceSize / shoulderWidth;
  // Leaning in makes face AND shoulders bigger. Their geometric mean is steadier than either alone.
  if (faceSize && shoulderWidth > faceSize) metrics.lean = Math.sqrt(faceSize * shoulderWidth);
  // Same idea using the outer eye corners: eyes are usually found more reliably than ears from the front.
  const eyeL = p(LM.leftEyeOuter);
  const eyeR = p(LM.rightEyeOuter);
  // The nose is the most reliable point in profile, where the eyes overlap.
  if (nose) metrics.faceForward = nose.x / width;
  const eye = eyeL && eyeR ? mid(eyeL, eyeR) : (eyeL ?? eyeR);
  if (nose && eye && dist(nose, eye) > 1)
    metrics.headPitch = deg(Math.atan2(nose.y - eye.y, Math.abs(nose.x - eye.x)));
  if (eyeL && eyeR) {
    const eyeDist = dist(eyeL, eyeR);
    if (shoulderWidth > eyeDist) metrics.headForwardEyes = eyeDist / shoulderWidth;
    if (eyeDist > 1) {
      const eyeMid = mid(eyeL, eyeR);
      // The camera doesn't move, so where the face sits in the frame is meaningful on its own.
      metrics.faceLow = eyeMid.y / height;
      metrics.faceSizeEyes = eyeDist;
      if (nose) metrics.headTilt = (nose.y - eyeMid.y) / eyeDist;
    }
  }

  if (world) {
    const w = (i: number): Point3 | null => {
      const l = world[i];
      // Visibility is shared with the 2D landmark of the same index.
      return l && (landmarks[i]?.visibility ?? 0) >= VISIBLE ? { x: l.x, y: l.y, z: l.z } : null;
    };
    const wEars = [w(LM.leftEar), w(LM.rightEar)] as const;
    const wSh = [w(LM.leftShoulder), w(LM.rightShoulder)] as const;
    const wHips = [w(LM.leftHip), w(LM.rightHip)] as const;
    const wEar = wEars[0] && wEars[1] ? mid3(wEars[0], wEars[1]) : (wEars[0] ?? wEars[1]);
    if (wSh[0] && wSh[1]) {
      const wShMid = mid3(wSh[0], wSh[1]);
      if (wEar) metrics.neck3d = fromVertical3d(wEar, wShMid);
      // Rounded shoulders come forward and in, shortening the shoulder line.
      metrics.shoulderRound3d = Math.hypot(
        wSh[0].x - wSh[1].x,
        wSh[0].y - wSh[1].y,
        wSh[0].z - wSh[1].z,
      );
      if (wHips[0] && wHips[1]) metrics.torso3d = fromVertical3d(wShMid, mid3(wHips[0], wHips[1]));
    }
  }

  let view: View = 'unknown';
  if (faceSize && shoulderWidth) {
    const ratio = shoulderWidth / faceSize;
    view = ratio > 1.8 ? 'front' : ratio > 1.1 ? 'angled' : 'side';
  } else if (sides.length === 1) view = 'side';

  const shouldersAtEdge = atEdge(landmarks[LM.leftShoulder]) || atEdge(landmarks[LM.rightShoulder]);

  // A hand near the face covers the points every metric relies on, so judging pauses.
  // The pose model's own hand points are guesses (it invents hands, even whole bodies, that
  // aren't in the picture), so only hands from the hand model count.
  const facePoints = FACE_POINTS.map((i) => landmarks[i]).filter((l) => l !== undefined);
  // A hand over the face can make the face points "invisible"; their positions are still close.
  const seen = facePoints.filter((l) => l.visibility >= VISIBLE);
  const faceBox = boundingBox(seen.length > 0 ? seen : facePoints);
  let handNearFace = false;
  if (faceBox) {
    // Enlarge the face box to take in the chin and cheeks: 0.6 × its longer side, in pixels.
    const marginPx = 0.6 * Math.max(faceBox.w * width, faceBox.h * height);
    const mx = marginPx / width;
    const my = marginPx / height;
    handNearFace = hands.some((points) =>
      points.some(
        (l) =>
          l.x > faceBox.x - mx &&
          l.x < faceBox.x + faceBox.w + mx &&
          l.y > faceBox.y - my &&
          l.y < faceBox.y + faceBox.h + my,
      ),
    );
  }

  const framing: Framing = {
    head: !!(nose || ears[0] || ears[1]),
    shoulders: !!(shoulders[0] && shoulders[1]) || sides.length > 0,
    hips: !!hipMid,
    handNearFace,
    shouldersAtEdge,
  };

  return { metrics, view, framing };
}
