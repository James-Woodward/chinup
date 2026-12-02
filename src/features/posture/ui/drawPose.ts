import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { LM } from '../domain/metrics';

const TONES: Record<string, string> = {
  good: '#22c55e',
  drifting: '#f59e0b',
  slouching: '#ef4444',
  paused: '#94a3b8',
  neutral: '#818cf8',
};

const SEGMENTS: [number, number][] = [
  [LM.leftEar, LM.leftShoulder],
  [LM.rightEar, LM.rightShoulder],
  [LM.leftShoulder, LM.rightShoulder],
  [LM.leftEyeOuter, LM.rightEyeOuter],
];

const isShoulder = (i: number) => i === LM.leftShoulder || i === LM.rightShoulder;

/** Draws the few points the app actually uses, coloured by posture status, plus any hands seen. */
export function drawPose(
  canvas: HTMLCanvasElement,
  landmarks: readonly NormalizedLandmark[] | null,
  hands: readonly (readonly NormalizedLandmark[])[],
  { width, height }: { width: number; height: number },
  tone: string,
  showShoulders = true,
) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (!landmarks) return;

  const pt = (i: number) => {
    if (!showShoulders && isShoulder(i)) return null;
    const l = landmarks[i];
    return l && l.visibility >= 0.5 ? { x: l.x * width, y: l.y * height } : null;
  };
  const color = TONES[tone] ?? TONES.neutral!;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.85;

  for (const [a, b] of SEGMENTS) {
    const pa = pt(a);
    const pb = pt(b);
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  for (const i of [
    LM.nose,
    LM.leftEyeOuter,
    LM.rightEyeOuter,
    LM.leftEar,
    LM.rightEar,
    LM.leftShoulder,
    LM.rightShoulder,
  ]) {
    const p = pt(i);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hands from the hand model, small and hollow so they read as "noticed", not "measured".
  ctx.lineWidth = 2;
  for (const points of hands)
    for (const l of points) {
      ctx.beginPath();
      ctx.arc(l.x * width, l.y * height, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
}
