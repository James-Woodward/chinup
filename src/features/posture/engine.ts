import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Camera } from './data/camera';
import type { CalibrationStore } from './data/calibrationStore';
import type { PoseDetector } from './data/poseDetector';
import {
  finishCalibration,
  advanceProgress,
  pressNext,
  startProgress,
  viewProgress,
  type CalibrationMode,
  type CalibrationProgress,
  type Calibration,
  type CalibrationSamples,
  type CalibrationStepKey,
} from './domain/calibration';
import {
  addCorrection,
  describeChanges,
  resetCorrections,
  type FeedbackKind,
  type ThresholdChange,
} from './domain/feedback';
import { createLandmarkFilter } from './domain/landmarkFilter';
import {
  computeMetrics,
  METRIC_INFO,
  type Framing,
  type MetricName,
  type Metrics,
  type View,
} from './domain/metrics';
import {
  initialMonitorState,
  step,
  type AlertKind,
  type MonitorSettings,
  type MonitorState,
} from './domain/monitor';

/**
 * Orchestrates camera → pose model → metrics → monitor/calibration, and exposes an immutable
 * snapshot for the UI (React subscribes with useSyncExternalStore). All decisions are made by
 * the pure domain functions; this class only wires adapters together and keeps time.
 */

export type EnginePhase = 'idle' | 'starting' | 'guide' | 'calibrating' | 'monitoring' | 'error';

export interface EngineSnapshot {
  phase: EnginePhase;
  error: string | null;
  monitor: MonitorState;
  calibration: Calibration | null;
  calibrationStep: {
    key: CalibrationStepKey;
    mode: CalibrationMode;
    /** Null while waiting for the user to press Next. */
    remainingMs: number | null;
    /** Automatic mode only. */
    totalRemainingMs: number | null;
  } | null;
  /** Why the last calibration attempt failed, or a warning about a weak one. */
  calibrationNote: string | null;
  /**
   * Set when pose detection fails on every frame (e.g. a browser the model can't run in), so
   * the user sees why nothing happens instead of a silently stuck screen.
   */
  detectionProblem: string | null;
  framing: Framing;
  view: View;
  latest: Metrics;
  brightness: number;
  fps: number;
  delegate: string;
  /** Which pose model is running. */
  model: string;
  /** Whether the hand model loaded, so the app can pause while a hand is on the face. */
  handTracking: boolean;
  cameraLabel: string;
  /** Result of the last "That was fine" / "I'm slouching" / reset, shown under the buttons. */
  feedbackNote: FeedbackNote | null;
  log: string[];
}

export interface FeedbackNote {
  /** success: it learned something; warning: nothing was saved; info: everything else. */
  tone: 'success' | 'warning' | 'info';
  title: string;
  text: string;
  /** What changed, one line per measurement, e.g. "Stricter about: head angle". */
  changes: string[];
}

const CHANGE_TEXT: Record<ThresholdChange['change'], string> = {
  added: 'Now also watching',
  stricter: 'Stricter about',
  relaxed: 'More relaxed about',
  removed: 'Stopped using',
};

export const describeChange = ({ metric, change }: ThresholdChange) =>
  `${CHANGE_TEXT[change]}: ${METRIC_INFO[metric].label.toLowerCase()}`;

export interface EngineDeps {
  store: CalibrationStore;
  createDetector: (onWarning: (m: string) => void) => Promise<PoseDetector>;
  /** `onEnded` fires if the camera stops by itself (laptop lid closed, sleep, unplugged). */
  openCamera: (video: HTMLVideoElement, onEnded: () => void) => Promise<Camera>;
  measureBrightness: (source: CanvasImageSource) => number;
  onAlert: (kind: AlertKind, metric: MetricName) => void;
  /** Played when the user has to switch what they're doing during calibration. */
  onCue: () => void;
  draw: (
    canvas: HTMLCanvasElement,
    landmarks: readonly NormalizedLandmark[] | null,
    hands: readonly (readonly NormalizedLandmark[])[],
    size: { width: number; height: number },
    tone: string,
    /** False in head-only mode: the shoulder points are the pose model's inventions. */
    showShoulders: boolean,
  ) => void;
  now?: () => number;
}

/**
 * What the pose model claims to see, for the developer log: how many of the 11 face points it
 * calls visible, the nose's visibility/presence scores, where the nose is, and hands seen.
 */
export function describeEvidence(
  landmarks: readonly NormalizedLandmark[],
  hands: readonly (readonly NormalizedLandmark[])[],
): string {
  const face = landmarks.slice(0, 11).filter((l) => l.visibility >= 0.5).length;
  const nose = landmarks[0];
  const n = nose
    ? `nose vis ${nose.visibility.toFixed(2)} pres ${nose.presence?.toFixed(2) ?? '?'} at (${nose.x.toFixed(2)}, ${nose.y.toFixed(2)})`
    : 'no nose';
  return `face points ${face}/11, ${n}, hands ${hands.length}`;
}

const fmtThreshold = (n: number | undefined) => (n === undefined ? 'off' : n.toFixed(3));

/** Steps where the user has to change what they're doing, so a timer moving there chimes. */
const CUE_STEPS: ReadonlySet<CalibrationStepKey> = new Set([
  'prepNatural',
  'natural',
  'prepSlouch',
]);

const VISIBLE_INTERVAL_MS = 100;
const HIDDEN_INTERVAL_MS = 1000;
const EMPTY_FRAMING: Framing = {
  head: false,
  shoulders: false,
  hips: false,
  handNearFace: false,
  shouldersAtEdge: false,
};

/**
 * Why the camera couldn't start, in words the user can act on, followed by the browser's own
 * error so a bug report says exactly what happened.
 */
export function startError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  const detail = ` (${e instanceof Error ? `${e.name}: ${e.message}` : String(e)})`;
  if (name === 'NotAllowedError')
    return `Camera access was blocked. Allow the camera in your browser’s address bar (on a Mac, also under Privacy → Camera in System Settings or System Preferences), then try again.${detail}`;
  if (name === 'NotReadableError' || name === 'AbortError')
    return `The camera is busy. Close other apps using it (Zoom, Teams, another tab), then try again.${detail}`;
  if (name === 'NotFoundError')
    return `No camera found. Plug one in, or open the laptop lid (a closed lid turns off the built-in camera, even with an external screen), then try again.${detail}`;
  return `Couldn’t start${detail}`;
}

export class PostureEngine {
  private snapshot: EngineSnapshot;
  private listeners = new Set<() => void>();
  private settings: MonitorSettings = { alertDelayMs: 3000, sensitivity: 1, disabled: new Set() };
  private camera: Camera | null = null;
  private detector: PoseDetector | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ticker: Worker | null = null;
  private busy = false;
  /** Frames in a row where detection threw. */
  private frameErrors = 0;
  private calibrationRun: {
    progress: CalibrationProgress;
    samples: CalibrationSamples;
    /** The step shown last, to chime when a timer (not the user) moves to the next one. */
    lastKey: CalibrationStepKey;
    headOnly: boolean;
  } | null = null;
  private fpsWindow = { frames: 0, since: 0 };
  /** The last few seconds of measurements while the person was clearly in view, for corrections. */
  private recent: { t: number; metrics: Metrics }[] = [];
  /** Steadies the pose model's frame-to-frame jitter before anything is measured or drawn. */
  private readonly landmarkFilter = createLandmarkFilter();
  private readonly now: () => number;

  private readonly deps: EngineDeps;

  constructor(deps: EngineDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => performance.now());
    this.snapshot = {
      phase: 'idle',
      error: null,
      monitor: initialMonitorState(),
      calibration: deps.store.load(),
      calibrationStep: null,
      calibrationNote: null,
      detectionProblem: null,
      framing: EMPTY_FRAMING,
      view: 'unknown',
      latest: {},
      brightness: 0,
      fps: 0,
      delegate: '—',
      model: '—',
      handTracking: false,
      cameraLabel: '',
      feedbackNote: null,
      log: [],
    };
  }

  // ---- subscription (useSyncExternalStore) ----
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  private update(patch: Partial<EngineSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  private log(message: string) {
    const line = `${new Date().toLocaleTimeString()}  ${message}`;
    this.update({ log: [line, ...this.snapshot.log].slice(0, 100) });
  }

  // ---- actions ----
  setSettings(settings: MonitorSettings) {
    this.settings = settings;
  }

  async start(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
    if (this.snapshot.phase !== 'idle' && this.snapshot.phase !== 'error') return;
    this.canvas = canvas;
    this.update({ phase: 'starting', error: null });
    try {
      const t0 = this.now();
      const [camera, detector] = await Promise.all([
        this.deps.openCamera(video, this.cameraLost),
        this.detector
          ? Promise.resolve(this.detector)
          : this.deps.createDetector((m) => this.log(m)),
      ]);
      this.camera = camera;
      this.detector = detector;
      this.log(
        `Ready in ${Math.round(this.now() - t0)} ms (${detector.model}, ${detector.delegate}, ${camera.label}).`,
      );
      this.update({
        phase: this.snapshot.calibration ? 'monitoring' : 'guide',
        delegate: detector.delegate,
        model: detector.model,
        handTracking: detector.handTracking,
        cameraLabel: camera.label,
      });
      this.startTicker();
    } catch (e) {
      this.log(`Start failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
      this.update({ phase: 'error', error: startError(e) });
    }
  }

  stop() {
    this.release();
    this.update({ phase: 'idle' });
  }

  /**
   * The camera stopped by itself: laptop lid closed, sleep, camera unplugged or access revoked.
   * Stop cleanly and say how to carry on. The calibration is kept; a half-done calibration
   * run is dropped, since its recordings may straddle the gap.
   */
  private readonly cameraLost = () => {
    if (!this.camera) return;
    this.log('Camera stopped by itself (lid closed, sleep, unplugged or access revoked).');
    this.release();
    this.calibrationRun = null;
    this.update({
      phase: 'error',
      error:
        'The camera stopped. This happens when a laptop lid closes or the computer sleeps, or the camera is unplugged. Click Start camera to carry on. Your calibration is kept.',
      calibrationStep: null,
      monitor: initialMonitorState(),
    });
  };

  private release() {
    document.removeEventListener('visibilitychange', this.updateRate);
    this.ticker?.terminate();
    this.ticker = null;
    this.camera?.stop();
    this.camera = null;
    this.landmarkFilter.reset();
    this.recent = [];
    this.frameErrors = 0;
    if (this.snapshot.detectionProblem) this.update({ detectionProblem: null });
  }

  openGuide() {
    this.calibrationRun = null;
    this.update({ phase: 'guide', calibrationStep: null, calibrationNote: null });
  }

  cancelGuide() {
    this.calibrationRun = null;
    this.update({
      phase: this.snapshot.calibration ? 'monitoring' : 'guide',
      calibrationStep: null,
    });
  }

  /**
   * `headOnly`: the shoulders are out of the picture, so learn from the face alone.
   * `mode`: "manual" waits for Next before each recording; "auto" runs on timers.
   */
  startCalibration({
    headOnly = false,
    mode = 'manual',
  }: { headOnly?: boolean; mode?: CalibrationMode } = {}) {
    const progress = startProgress(mode, this.now());
    this.calibrationRun = {
      progress,
      samples: { good: [], natural: [], slouch: [] },
      lastKey: viewProgress(progress, this.now()).step.key,
      headOnly,
    };
    // Show the first step now, not on the next processed frame: if frames fail, the user
    // must still see that calibration started.
    this.update({
      phase: 'calibrating',
      calibrationNote: null,
      calibrationStep: this.stepView(progress),
    });
    this.log(
      `Calibration started (${mode === 'auto' ? 'automatic' : 'step by step'}${headOnly ? ', head only' : ''}).`,
    );
  }

  private stepView(progress: CalibrationProgress): EngineSnapshot['calibrationStep'] {
    const { step: s, remainingMs, totalRemainingMs } = viewProgress(progress, this.now());
    return { key: s.key, mode: progress.mode, remainingMs, totalRemainingMs };
  }

  /** Step-by-step calibration: the user is ready, start the next recording. */
  nextCalibrationStep() {
    const run = this.calibrationRun;
    if (!run) return;
    run.progress = pressNext(run.progress, this.now());
    this.update({ calibrationStep: this.stepView(run.progress) });
    run.lastKey = viewProgress(run.progress, this.now()).step.key; // the user moved on: no chime
  }

  resetCalibration() {
    this.deps.store.clear();
    this.update({ calibration: null, monitor: initialMonitorState() });
    this.openGuide();
  }

  /**
   * Save the last few seconds as a labelled example and re-learn. "That was fine" takes the
   * posture that triggered the alert (the alert delay's worth); "I'm slouching" the last 2 s.
   */
  feedback(kind: FeedbackKind) {
    const cal = this.snapshot.calibration;
    if (!cal) return;
    const windowMs = kind === 'false-alarm' ? Math.max(this.settings.alertDelayMs, 2000) : 2000;
    const since = this.now() - windowMs;
    const frames = this.recent.filter((f) => f.t >= since).map((f) => f.metrics);
    const result = addCorrection(cal, kind, frames, Date.now(), this.settings.alertDelayMs);

    if (!result.ok) {
      const notes = {
        'no-frames': 'I couldn’t see you clearly just now. Try again in a moment.',
        conflict:
          'That looks like the slouch you showed me during calibration, so I can’t mark it as fine. If your setup changed, recalibrate.',
        'no-difference':
          'I couldn’t see a difference from your good posture (or from postures you marked fine), so I didn’t save it. Slouch the way you do, hold it for a second, then click.',
      } as const;
      this.update({
        feedbackNote: {
          tone: 'warning',
          title: 'Not saved',
          text: notes[result.reason],
          changes: [],
        },
      });
      this.log(`Correction ${kind} not used: ${result.reason}`);
      return;
    }
    this.deps.store.save(result.calibration);
    const changes = describeChanges(cal.thresholds, result.calibration.thresholds);
    const text =
      kind === 'false-alarm'
        ? 'That posture won’t alert again.'
        : result.overrode
          ? 'I’ll catch that slouch next time. It looked like how you sat during “work as usual”, so I may now also alert while you work like that. If so, click “That was fine”.'
          : 'I’ll catch that slouch next time.';
    this.update({
      calibration: result.calibration,
      // Re-evaluate from a clean slate so the correction applies immediately.
      monitor: { ...this.snapshot.monitor, badSince: null, status: 'good' },
      feedbackNote: {
        tone: 'success',
        title: changes.length > 0 ? '✓ Learning improved' : '✓ Saved',
        // Nothing changed only when it was already about to get this right.
        text: changes.length > 0 ? text : 'Nothing needed to change: I already had this one.',
        changes: changes.map(describeChange),
      },
    });
    this.logThresholds(
      `Correction ${kind} (${frames.length} frames), re-learned`,
      cal,
      result.calibration,
    );
  }

  /** Forget everything taught with the feedback buttons; keep the calibration itself. */
  resetCorrections() {
    const cal = this.snapshot.calibration;
    if (!cal || cal.corrections.length === 0) return;
    const reset = resetCorrections(cal, this.settings.alertDelayMs);
    this.deps.store.save(reset);
    this.update({
      calibration: reset,
      monitor: { ...this.snapshot.monitor, badSince: null, status: 'good' },
      feedbackNote: {
        tone: 'info',
        title: 'Back to your calibration',
        text: 'I forgot everything you taught me with these buttons.',
        changes: [],
      },
    });
    this.logThresholds('Corrections reset', cal, reset);
  }

  private logThresholds(title: string, before: Calibration, after: Calibration) {
    const names = new Set([
      ...Object.keys(before.thresholds),
      ...Object.keys(after.thresholds),
    ]) as Set<MetricName>;
    const changes = [...names]
      .filter((m) => before.thresholds[m] !== after.thresholds[m])
      .map(
        (m) => `${m} ${fmtThreshold(before.thresholds[m])}→${fmtThreshold(after.thresholds[m])}`,
      );
    this.log(`${title}: ${changes.length ? changes.join(', ') : 'no threshold changed'}`);
  }

  // ---- loop ----
  private readonly updateRate = () =>
    this.ticker?.postMessage(document.hidden ? HIDDEN_INTERVAL_MS : VISIBLE_INTERVAL_MS);

  private startTicker() {
    this.ticker?.terminate();
    this.ticker = new Worker(new URL('./data/ticker.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.ticker.addEventListener('message', () => void this.tick());
    document.addEventListener('visibilitychange', this.updateRate);
    this.updateRate();
  }

  private async tick() {
    if (!this.camera || !this.detector || this.busy || this.camera.video.readyState < 2) return;
    this.busy = true;
    let frame: Awaited<ReturnType<Camera['frame']>> | null = null;
    try {
      frame = await this.camera.frame();
      const now = this.now();
      const brightness = this.deps.measureBrightness(frame.source);
      const raw = this.detector.detect(frame.source, now);
      if (!raw) this.landmarkFilter.reset(); // don't blend the next person in with the last one
      const pose = raw
        ? { ...raw, landmarks: this.landmarkFilter.filter(raw.landmarks, now / 1000) }
        : null;
      const computed = pose
        ? computeMetrics(pose.landmarks, pose.world, frame.width, frame.height, pose.hands)
        : null;

      this.countFrame(now);
      const patch: Partial<EngineSnapshot> = { brightness };
      if (this.frameErrors > 0) {
        this.log(`Frames working again after ${this.frameErrors} failed.`);
        this.frameErrors = 0;
        patch.detectionProblem = null;
      }
      if (computed)
        Object.assign(patch, {
          framing: computed.framing,
          view: computed.view,
          latest: computed.metrics,
        });

      if (this.snapshot.phase === 'calibrating')
        this.calibrationTick(now, computed?.metrics ?? null, computed?.framing ?? null, patch);
      else if (this.snapshot.phase === 'monitoring' && this.snapshot.calibration) {
        const r = step(
          this.snapshot.monitor,
          {
            now,
            metrics: computed?.metrics ?? null,
            framing: computed?.framing ?? null,
            brightness,
          },
          this.snapshot.calibration,
          this.settings,
        );
        patch.monitor = r.state;
        if (computed && r.state.status !== 'paused') {
          this.recent.push({ t: now, metrics: computed.metrics });
          this.recent = this.recent.filter((f) => f.t >= now - 10_000);
        }
        const evidence = pose ? describeEvidence(pose.landmarks, pose.hands) : 'no pose';
        const was = this.snapshot.monitor.status;
        const is = r.state.status;
        // good ↔ drifting flips often and says little; every other change is worth a line.
        if (
          was !== is &&
          !(['good', 'drifting'].includes(was) && ['good', 'drifting'].includes(is))
        )
          this.log(`Status ${was} → ${is} (${evidence})`);
        if (r.alert && r.state.worst) {
          this.deps.onAlert(r.alert, r.state.worst);
          this.log(
            `${r.alert}${document.hidden ? ' (in background)' : ''}: ${METRIC_INFO[r.state.worst].label} (${evidence})`,
          );
        }
      }

      if (!document.hidden) {
        this.update(patch);
        if (this.canvas) {
          const tone =
            this.snapshot.phase === 'monitoring' ? this.snapshot.monitor.status : 'neutral';
          this.deps.draw(
            this.canvas,
            pose?.landmarks ?? null,
            pose?.hands ?? [],
            frame,
            tone,
            !this.headOnlyNow(),
          );
        }
      } else {
        this.snapshot = { ...this.snapshot, ...patch }; // no re-render while hidden
      }
    } catch (e) {
      this.frameFailed(e);
    } finally {
      frame?.release();
      this.busy = false;
    }
  }

  /** About 2 seconds of failures in a row: tell the user, rather than look stuck. */
  private static readonly FRAME_ERRORS_BEFORE_PROBLEM = 20;

  private frameFailed(e: unknown) {
    this.frameErrors++;
    const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    if (this.frameErrors === 1) {
      this.log(`Frame error: ${detail}`);
      console.error('Anti-Sloucher frame error', e);
    }
    if (this.frameErrors === PostureEngine.FRAME_ERRORS_BEFORE_PROBLEM) {
      this.log(`Frames keep failing (${this.frameErrors} in a row).`);
      this.update({
        detectionProblem: `Pose detection isn’t working in this browser, so nothing can be measured. Try Chrome or Edge, or send this message to the developer. (${detail})`,
      });
    }
  }

  /** Whether the current calibration run, or the active calibration, ignores the shoulders. */
  private headOnlyNow(): boolean {
    if (this.snapshot.phase === 'calibrating') return this.calibrationRun?.headOnly ?? false;
    if (this.snapshot.phase === 'monitoring') return this.snapshot.calibration?.headOnly ?? false;
    return false; // in the guide, show everything so the user can judge the framing
  }

  private countFrame(now: number) {
    const w = this.fpsWindow;
    if (w.since === 0) w.since = now;
    w.frames++;
    if (now - w.since >= 1000) {
      this.snapshot = { ...this.snapshot, fps: (w.frames * 1000) / (now - w.since) };
      w.frames = 0;
      w.since = now;
    }
  }

  private calibrationTick(
    now: number,
    metrics: Metrics | null,
    framing: Framing | null,
    patch: Partial<EngineSnapshot>,
  ) {
    const run = this.calibrationRun;
    if (!run) return;
    const progress = advanceProgress(run.progress, now);

    if (progress) {
      run.progress = progress;
      const { step: s, remainingMs, totalRemainingMs } = viewProgress(progress, now);
      // A timer moved on and the user has to change what they're doing: chime.
      if (s.key !== run.lastKey && CUE_STEPS.has(s.key)) this.deps.onCue();
      run.lastKey = s.key;
      // Skip frames with a hand over the face: those points are unreliable.
      if (s.collect && metrics && !framing?.handNearFace)
        run.samples[s.key as keyof CalibrationSamples].push(metrics);
      patch.calibrationStep = { key: s.key, mode: progress.mode, remainingMs, totalRemainingMs };
      return;
    }

    this.calibrationRun = null;
    this.deps.onCue();
    const result = finishCalibration(run.samples, this.settings.alertDelayMs, Date.now(), {
      headOnly: run.headOnly,
    });
    patch.calibrationStep = null;
    if (!result.ok) {
      patch.phase = 'guide';
      patch.calibrationNote =
        result.reason === 'not-visible'
          ? 'I couldn’t see you clearly. Check the framing and lighting, then try again.'
          : 'Your slouch looked just like normal movement. In step 3, slouch the way you really do and hold it.';
      this.log(`Calibration failed: ${result.reason}`);
      return;
    }
    const { calibration, learned } = result;
    this.deps.store.save(calibration);
    Object.assign(patch, {
      phase: 'monitoring',
      calibration,
      monitor: initialMonitorState(),
      calibrationNote:
        calibration.quality === 'weak'
          ? 'Calibration is weak: your slouch was only slightly different from normal movement. Recalibrate with a clearer slouch, or move the camera nearer eye level.'
          : null,
    } satisfies Partial<EngineSnapshot>);
    for (const [name, d] of Object.entries(learned.details) as [
      MetricName,
      { natural: number; slouch: number },
    ][]) {
      const th = learned.thresholds[name];
      this.log(
        `  ${name}: normal ${d.natural.toFixed(3)}, slouch ${d.slouch.toFixed(3)} → ${th === undefined ? 'ignored' : `alert at ${th.toFixed(3)}`}`,
      );
    }
    this.log(
      `Calibrated (${calibration.quality}), watching ${Object.keys(calibration.thresholds).length} measurements.`,
    );
  }
}
