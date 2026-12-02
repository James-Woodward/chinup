import { afterEach, describe, expect, it, vi } from 'vitest';
import { frontPose, hand } from '../../test/poses';
import type { Camera } from './data/camera';
import type { PoseDetector } from './data/poseDetector';
import type { Calibration } from './domain/calibration';
import { describeChange, describeEvidence, PostureEngine, startError } from './engine';

describe('describeEvidence', () => {
  it('summarises what the pose model claims to see, for the developer log', () => {
    expect(describeEvidence(frontPose(0).img, [hand(0.5, 0.9)])).toBe(
      'face points 5/11, nose vis 0.99 pres ? at (0.50, 0.30), hands 1',
    );
  });
});

describe('describeChange', () => {
  it('words a threshold change for the user', () => {
    expect(describeChange({ metric: 'faceForward', change: 'stricter' })).toBe(
      'Stricter about: head shifted across frame (side view)',
    );
    expect(describeChange({ metric: 'headPitch', change: 'added' })).toBe(
      'Now also watching: head angle (eyes to nose)',
    );
  });
});

describe('startError', () => {
  it('turns camera errors into something the user can act on', () => {
    expect(startError(new DOMException('', 'NotAllowedError'))).toMatch(/blocked/);
    expect(startError(new DOMException('', 'NotReadableError'))).toMatch(/busy/);
    expect(startError(new DOMException('Requested device not found', 'NotFoundError'))).toMatch(
      /^No camera found\..*\(NotFoundError: Requested device not found\)$/,
    );
    // Not the same problem as a missing camera: say what the browser said.
    expect(startError(new DOMException('width', 'OverconstrainedError'))).toBe(
      'Couldn’t start (OverconstrainedError: width)',
    );
    expect(startError(new Error('boom'))).toBe('Couldn’t start (Error: boom)');
  });
});

const calibration: Calibration = {
  baseline: {},
  thresholds: {},
  rejected: [],
  quality: 'good',
  createdAt: 0,
  headOnly: false,
  samples: { good: [], natural: [], slouch: [] },
  corrections: [],
};

/** An engine wired to fakes. `tick()` stands in for the timer worker's message. */
function setup({
  stored = calibration,
  detect = () => null,
  frame,
}: {
  stored?: Calibration | null;
  detect?: PoseDetector['detect'];
  frame?: Camera['frame'];
} = {}) {
  const ticks: (() => void)[] = [];
  vi.stubGlobal(
    'Worker',
    class {
      addEventListener(_type: string, listener: () => void) {
        ticks.push(listener);
      }
      postMessage() {}
      terminate() {}
    },
  );
  const ended: (() => void)[] = [];
  const stop = vi.fn<() => void>();
  const detector: PoseDetector = {
    model: 'test',
    delegate: 'CPU',
    handTracking: false,
    detect,
    close: () => {},
  };
  const canvas = document.createElement('canvas');
  const engine = new PostureEngine({
    store: { load: () => stored, save: () => {}, clear: () => {} },
    createDetector: async () => detector,
    openCamera: async (video, onEnded) => {
      ended.push(onEnded);
      return {
        video,
        label: 'Laptop camera',
        frame:
          frame ?? (async () => ({ source: canvas, width: 640, height: 480, release: () => {} })),
        stop,
      };
    },
    measureBrightness: () => 128,
    onAlert: () => {},
    onCue: () => {},
    draw: () => {},
  });
  const video = document.createElement('video');
  Object.defineProperty(video, 'readyState', { value: 4 }); // has a frame to show
  const start = () => engine.start(video, canvas);
  /** One timer tick, finished (the engine processes frames asynchronously). */
  const tick = async () => {
    ticks.at(-1)!();
    await new Promise((r) => setTimeout(r, 0));
  };
  return { engine, ended, stop, start, tick };
}

describe('PostureEngine, when the camera stops by itself', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says how to carry on, keeps the calibration, and can start again', async () => {
    const { engine, ended, stop, start } = setup();
    await start();
    expect(engine.getSnapshot().phase).toBe('monitoring');

    ended[0]!(); // laptop lid closed
    const snap = engine.getSnapshot();
    expect(snap.phase).toBe('error');
    expect(snap.error).toMatch(/camera stopped.*Start camera/i);
    expect(snap.calibration).toBe(calibration);
    expect(stop).toHaveBeenCalledOnce();

    await start(); // lid opened, "Start camera" clicked
    expect(engine.getSnapshot().phase).toBe('monitoring');
    expect(engine.getSnapshot().error).toBeNull();
  });

  it('drops a half-done calibration run', async () => {
    const { engine, ended, start } = setup();
    await start();
    engine.startCalibration();
    ended[0]!();
    expect(engine.getSnapshot().phase).toBe('error');
    expect(engine.getSnapshot().calibrationStep).toBeNull();
  });

  it('ignores the event after the user stopped the camera', async () => {
    const { engine, ended, start } = setup();
    await start();
    engine.stop();
    ended[0]!();
    expect(engine.getSnapshot().phase).toBe('idle');
  });
});

describe('PostureEngine, when frames fail', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the first calibration step at once, before any frame is processed', async () => {
    const { engine, start } = setup({ stored: null });
    await start();
    engine.startCalibration({ mode: 'manual' });
    expect(engine.getSnapshot().calibrationStep).toMatchObject({
      key: 'prepGood',
      remainingMs: null,
    });
    engine.nextCalibrationStep();
    expect(engine.getSnapshot().calibrationStep?.key).toBe('good');
  });

  it('tells the user when detection fails on every frame, and clears it once frames work', async () => {
    let broken = true;
    const { engine, start, tick } = setup({
      stored: null,
      detect: () => {
        if (broken) throw new TypeError('texImage2D: unsupported source');
        return null;
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await start();
    for (let i = 0; i < 19; i++) await tick();
    expect(engine.getSnapshot().detectionProblem).toBeNull(); // a brief glitch isn't a problem
    await tick();
    expect(engine.getSnapshot().detectionProblem).toMatch(
      /isn’t working in this browser.*\(TypeError: texImage2D: unsupported source\)$/,
    );
    expect(engine.getSnapshot().log.filter((l) => l.includes('Frame error'))).toHaveLength(1);

    broken = false;
    await tick();
    expect(engine.getSnapshot().detectionProblem).toBeNull();
  });

  it('keeps going after the camera fails to give a frame', async () => {
    let calls = 0;
    const detect = vi.fn<PoseDetector['detect']>(() => null);
    const { start, tick } = setup({
      detect,
      frame: async () => {
        calls++;
        if (calls === 1) throw new DOMException('no frame', 'InvalidStateError');
        return {
          source: document.createElement('canvas'),
          width: 640,
          height: 480,
          release: () => {},
        };
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await start();
    await tick(); // fails
    await tick(); // must still run
    expect(detect).toHaveBeenCalledOnce();
  });
});
