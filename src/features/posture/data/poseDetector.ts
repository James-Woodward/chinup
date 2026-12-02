import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type Landmark,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

export interface PoseResult {
  landmarks: NormalizedLandmark[];
  world: Landmark[] | undefined;
  /** Hands actually seen in the picture (21 points each). Empty when none, or when hand tracking is off. */
  hands: NormalizedLandmark[][];
}

/** What the app needs from a pose model. MediaPipe today; anything else later. */
export interface PoseDetector {
  /** Which model is running, for the developer view. */
  readonly model: string;
  readonly delegate: 'GPU' | 'CPU';
  /** False when the hand model couldn't load: the app then never pauses for hands. */
  readonly handTracking: boolean;
  detect(source: TexImageSource, timestampMs: number): PoseResult | null;
  close(): void;
}

export type PoseModel = 'lite' | 'full';

const MODELS = 'https://storage.googleapis.com/mediapipe-models';
const poseModelUrl = (model: PoseModel) =>
  `${MODELS}/pose_landmarker/pose_landmarker_${model}/float16/1/pose_landmarker_${model}.task`;
const HAND_MODEL_URL = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`;

type Delegate = 'GPU' | 'CPU';

/** Creates a MediaPipe task on the GPU, falling back to the CPU. */
async function withFallback<T>(
  create: (delegate: Delegate) => Promise<T>,
  onWarning: (message: string) => void,
  name: string,
): Promise<{ task: T; delegate: Delegate }> {
  try {
    return { task: await create('GPU'), delegate: 'GPU' };
  } catch (e) {
    onWarning(`${name}: GPU unavailable, using CPU (${String(e)})`);
    return { task: await create('CPU'), delegate: 'CPU' };
  }
}

/**
 * Loads MediaPipe Pose Landmarker plus Hand Landmarker.
 *
 * The pose model *guesses* where the hands are even when they're out of the picture (and, when
 * the shoulders are out of frame, invents a whole upper body), so its hand points can't tell
 * "hand on the chin" from "hand on the keyboard". Hand Landmarker only reports hands it sees.
 */
export async function createMediaPipeDetector(
  // "full" over "lite": lite's points shook visibly in a close-up side view, even filtered.
  model: PoseModel = 'full',
  onWarning: (message: string) => void = () => {},
): Promise<PoseDetector> {
  // The WASM runtime is copied into /public by scripts/copy-mediapipe-wasm.mjs.
  const fileset = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe-wasm`);

  const [pose, hands] = await Promise.all([
    withFallback(
      (delegate) =>
        PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: poseModelUrl(model), delegate },
          runningMode: 'VIDEO',
          numPoses: 1,
          // Lower than MediaPipe's defaults so tracking holds on in dim light.
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        }),
      onWarning,
      'Pose model',
    ),
    // Optional: without it the app still works, it just can't pause for a hand on the face.
    withFallback(
      (delegate) =>
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
        }),
      onWarning,
      'Hand model',
    ).catch((e: unknown) => {
      onWarning(`Hand tracking unavailable, won't pause for hands (${String(e)})`);
      return null;
    }),
  ]);

  return {
    model: `MediaPipe Pose ${model}`,
    delegate: pose.delegate,
    handTracking: hands !== null,
    detect(source, timestampMs) {
      const result = pose.task.detectForVideo(source, timestampMs);
      const landmarks = result.landmarks[0];
      if (!landmarks) return null;
      return {
        landmarks,
        world: result.worldLandmarks[0],
        hands: hands?.task.detectForVideo(source, timestampMs).landmarks ?? [],
      };
    },
    close: () => {
      pose.task.close();
      hands?.task.close();
    },
  };
}
