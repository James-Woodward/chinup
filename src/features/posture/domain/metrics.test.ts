import { describe, expect, it } from 'vitest';
import { H, W, at, blank, frontPose, hand, leanIn } from '../../../test/poses';
import { METRIC_INFO, computeMetrics, type MetricName } from './metrics';
import { metricScore, scoreMetrics } from './scoring';

const good = frontPose(0);
const base = computeMetrics(good.img, good.world, W, H);

describe('computeMetrics: front camera', () => {
  it('scores good posture as 0 against itself', () => {
    expect(scoreMetrics(base.metrics, base.metrics, 1).score).toBe(0);
  });

  it('detects a 6 cm forward head through depth metrics, which 2D angles miss', () => {
    const fwd = frontPose(0.06);
    const { perMetric } = scoreMetrics(
      computeMetrics(fwd.img, fwd.world, W, H).metrics,
      base.metrics,
      1,
    );
    expect(perMetric.neckAngle ?? 0).toBeLessThan(1);
    expect(perMetric.headForward).toBeGreaterThanOrEqual(1);
    expect(perMetric.headForwardEyes).toBeGreaterThanOrEqual(1);
  });

  it('detects leaning the whole upper body toward the screen', () => {
    const leaned = computeMetrics(leanIn(good, 1.075), good.world, W, H);
    expect(scoreMetrics(leaned.metrics, base.metrics, 1).perMetric.lean).toBeGreaterThanOrEqual(1);
  });

  it('flags a real-webcam 8.2% face growth (prototype measurement) by default', () => {
    expect(metricScore('closeness', 139.405, 128.878, 1)).toBeGreaterThanOrEqual(1);
  });

  it('computes face-only metrics from eyes and nose', () => {
    expect(base.metrics.faceLow).toBeCloseTo(0.28);
    expect(base.metrics.faceSizeEyes).toBeGreaterThan(0);
    expect(base.metrics.headTilt).toBeDefined();
  });

  it('ignores metrics a user switched off', () => {
    const fwd = frontPose(0.06);
    const m = computeMetrics(fwd.img, fwd.world, W, H).metrics;
    expect(scoreMetrics(m, base.metrics, 1, new Set(['shoulderTilt'])).score).toBe(0);
  });
});

/**
 * Rebuilt from the user's screenshot: face in profile, shoulders out of the picture. The pose
 * model invented a small body: "ears" on the cheek, "shoulders" on the jaw, "hands" near the face.
 */
function sideHeadOnly() {
  const img = blank();
  img[0] = at(0.61, 0.58); // nose
  img[3] = at(0.55, 0.5); // eyes overlap in profile
  img[6] = at(0.58, 0.5);
  img[7] = at(0.44, 0.51); // ears guessed on the cheek
  img[8] = at(0.5, 0.51);
  img[9] = at(0.6, 0.66); // mouth
  img[10] = at(0.62, 0.66);
  img[11] = at(0.25, 0.86); // shoulders guessed on the jaw
  img[12] = at(0.46, 0.85);
  for (const i of [15, 17, 19, 21]) img[i] = at(0.4, 0.7); // guessed hands
  for (const i of [16, 18, 20, 22]) img[i] = at(0.5, 0.75);
  return img;
}

const near = (hands: ReturnType<typeof hand>[]) =>
  computeMetrics(good.img, good.world, W, H, hands).framing.handNearFace;

describe('computeMetrics: hand near the face (from Hand Landmarker)', () => {
  it('pauses for a hand at the mouth, not for hands on the keyboard', () => {
    expect(base.framing.handNearFace).toBe(false);
    expect(near([hand(0.5, 0.42)])).toBe(true);
    expect(near([hand(0.6, 0.9), hand(0.4, 0.9)])).toBe(false);
  });

  it('ignores hands the pose model invents (user screenshot: "Paused" with no hand in view)', () => {
    expect(computeMetrics(sideHeadOnly(), undefined, W, H, []).framing.handNearFace).toBe(false);
  });

  it('still notices a real hand on the chin in that side view', () => {
    const img = sideHeadOnly();
    expect(computeMetrics(img, undefined, W, H, [hand(0.6, 0.74)]).framing.handNearFace).toBe(true);
  });

  it('still notices a hand that covers the face so well the face points drop out', () => {
    const covered = frontPose(0).img.map((l, i) => (i <= 10 ? { ...l, visibility: 0.2 } : l));
    expect(computeMetrics(covered, undefined, W, H, [hand(0.5, 0.3)]).framing.handNearFace).toBe(
      true,
    );
  });
});

describe('computeMetrics: framing', () => {
  it('flags shoulders cut off at the edge of the picture', () => {
    expect(base.framing.shouldersAtEdge).toBe(false);
    const cropped = frontPose(0);
    cropped.img[11] = at(0.3, 0.995);
    cropped.img[12] = at(0.55, 0.99);
    expect(computeMetrics(cropped.img, cropped.world, W, H).framing.shouldersAtEdge).toBe(true);
  });
});

describe('METRIC_INFO.needsShoulders', () => {
  it('matches what each measurement actually uses', () => {
    const noShoulders = good.img.map((l, i) =>
      i === 11 || i === 12 ? { ...l, visibility: 0 } : l,
    );
    const headOnly = Object.keys(computeMetrics(noShoulders, good.world, W, H).metrics);
    const all = Object.keys(base.metrics) as MetricName[];
    for (const name of all)
      expect({ name, needsShoulders: !!METRIC_INFO[name].needsShoulders }).toEqual({
        name,
        needsShoulders: !headOnly.includes(name),
      });
  });
});
