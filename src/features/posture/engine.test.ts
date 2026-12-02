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

describe('PostureEngine, when the camera stops by itself', () => {
  afterEach(() => vi.unstubAllGlobals());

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

  function setup() {
    vi.stubGlobal(
      'Worker',
      class {
        addEventListener() {}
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
      detect: () => null,
      close: () => {},
    };
    const engine = new PostureEngine({
      store: { load: () => calibration, save: () => {}, clear: () => {} },
      createDetector: async () => detector,
      openCamera: async (video, onEnded) => {
        ended.push(onEnded);
        return { video, label: 'Laptop camera', frame: vi.fn<Camera['frame']>(), stop };
      },
      measureBrightness: () => 128,
      onAlert: () => {},
      onCue: () => {},
      draw: () => {},
    });
    const start = () =>
      engine.start(document.createElement('video'), document.createElement('canvas'));
    return { engine, ended, stop, start };
  }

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
