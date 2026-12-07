import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  notificationState,
  notify,
  playSound,
  requestNotifications,
  unlockAudio,
} from '../features/alerts';
import {
  CalibrationGuide,
  DeveloperPanel,
  FeedbackBar,
  FramingBadges,
  guessHeadOnly,
  type GuideChoices,
  METRIC_INFO,
  PostureEngine,
  StatusCard,
  createLocalCalibrationStore,
  createMediaPipeDetector,
  drawPose,
  measureBrightness,
  openCamera,
} from '../features/posture';
import { SettingsPanel } from '../features/settings/SettingsPanel';
import { Footer } from './Footer';
import { LogoMark, Wordmark } from './Logo';
import { tipsHref } from './tips';
import { loadSettings, saveSettings, type Settings } from '../features/settings/settings';

/** Read by the alert callback, which runs outside React (from the detection loop). */
const alertPrefs: Pick<Settings, 'sound' | 'soundId' | 'volume'> = {
  sound: true,
  soundId: 'chime',
  volume: 50,
};
/** Calibration cues play even with alerts muted: in automatic mode they're the only prompt. */
const playCue = () => playSound(alertPrefs.soundId, Math.max(alertPrefs.volume, 30));

export function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [notifications, setNotifications] = useState(notificationState);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Composition root: the one place where concrete adapters are chosen.
  const [engine] = useState(
    () =>
      new PostureEngine({
        store: createLocalCalibrationStore(),
        createDetector: (onWarning) => createMediaPipeDetector('full', onWarning),
        openCamera,
        measureBrightness,
        draw: drawPose,
        onCue: playCue,
        onAlert: (kind, metric) => {
          if (alertPrefs.sound) playSound(alertPrefs.soundId, alertPrefs.volume);
          const advice = METRIC_INFO[metric].advice;
          notify(kind === 'reminder' ? 'Still slouching' : 'Posture check', advice);
        },
      }),
  );
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot);

  useEffect(() => {
    alertPrefs.sound = settings.sound;
    alertPrefs.soundId = settings.soundId;
    alertPrefs.volume = settings.volume;
    saveSettings(settings);
    engine.setSettings({
      alertDelayMs: settings.alertDelaySec * 1000,
      sensitivity: settings.sensitivity,
      disabled: new Set(settings.disabledMetrics),
    });
  }, [engine, settings]);

  useEffect(() => () => engine.stop(), [engine]);

  const start = () => {
    unlockAudio(); // inside the click, so sound works later even in the background
    void engine.start(videoRef.current!, canvasRef.current!);
  };

  const { phase } = snapshot;
  const showGuide = phase === 'guide' || phase === 'calibrating';

  // Until the user picks, guess "head only" live from what the camera sees.
  const [headOnlyChoice, setHeadOnlyChoice] = useState<boolean | null>(null);
  const choices: GuideChoices = {
    setup: settings.setup,
    mode: settings.calibrationMode,
    headOnly: headOnlyChoice ?? snapshot.calibration?.headOnly ?? guessHeadOnly(snapshot.framing),
  };
  const changeChoices = ({ headOnly, setup, mode }: Partial<GuideChoices>) => {
    if (headOnly !== undefined) setHeadOnlyChoice(headOnly);
    if (setup || mode)
      setSettings((s) => ({
        ...s,
        setup: setup ?? s.setup,
        calibrationMode: mode ?? s.calibrationMode,
      }));
  };
  const live = phase !== 'idle' && phase !== 'error';

  return (
    <div className="app">
      <header className="app__header">
        <LogoMark />
        <h1>
          <Wordmark />
        </h1>
        <span
          className="privacy-pill"
          title="Everything runs in your browser. No video or images are uploaded."
        >
          🔒 On-device
        </span>
        <a className="app__tips" href={tipsHref()} target="_blank" rel="noopener">
          Tips
        </a>
      </header>

      {!live && (
        <section className="welcome">
          <h2>Your posture coach, right in the browser</h2>
          <ul>
            <li>
              <strong>Any webcam, any angle.</strong> Laptop or desk; in front, above or to the
              side.
            </li>
            <li>
              <strong>Learns how you sit.</strong> A short, guided calibration teaches it your good
              posture and your slouch.
            </li>
            <li>
              <strong>Private by design.</strong> Video never leaves your device. No account, no
              server.
            </li>
          </ul>
          {snapshot.error && (
            <p className="error" role="alert">
              {snapshot.error}
            </p>
          )}
          <button className="primary large" onClick={start}>
            Start camera
          </button>
          <p className="hint">Your browser will ask for camera access.</p>
        </section>
      )}

      <main className={showGuide ? 'layout layout--guide' : 'layout'} hidden={!live}>
        <div className="stage">
          <video ref={videoRef} muted playsInline />
          <canvas ref={canvasRef} />
          {phase === 'starting' && <div className="stage__loading">Loading pose model…</div>}
          {showGuide && <FramingBadges framing={snapshot.framing} headOnly={choices.headOnly} />}
          {snapshot.detectionProblem && (
            <p className="stage__problem" role="alert">
              {snapshot.detectionProblem}
            </p>
          )}
        </div>

        {showGuide ? (
          <CalibrationGuide
            snapshot={snapshot}
            choices={choices}
            onChoicesChange={changeChoices}
            onStart={() =>
              engine.startCalibration({ headOnly: choices.headOnly, mode: choices.mode })
            }
            onNext={() => engine.nextCalibrationStep()}
            onCancel={() => engine.cancelGuide()}
          />
        ) : (
          <aside className="sidebar">
            <StatusCard snapshot={snapshot} />
            <FeedbackBar
              snapshot={snapshot}
              onFeedback={(k) => engine.feedback(k)}
              onReset={() => engine.resetCorrections()}
              helpHref={tipsHref('false-alerts')}
            />
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              notifications={notifications}
              onEnableNotifications={async () => setNotifications(await requestNotifications())}
              onTestAlert={() => {
                unlockAudio();
                if (settings.sound) playSound(settings.soundId, settings.volume);
                notify('Posture check', 'This is what an alert looks like.');
              }}
              onPreviewSound={(id, volume) => {
                unlockAudio();
                playSound(id, volume);
              }}
              onRecalibrate={() => engine.openGuide()}
              canRecalibrate={phase === 'monitoring'}
            />
          </aside>
        )}

        {settings.developer && (
          <DeveloperPanel
            snapshot={snapshot}
            disabled={settings.disabledMetrics}
            onToggleMetric={(name, on) =>
              setSettings((s) => ({
                ...s,
                disabledMetrics: on
                  ? s.disabledMetrics.filter((m) => m !== name)
                  : [...s.disabledMetrics, name],
              }))
            }
          />
        )}
      </main>

      <Footer />
    </div>
  );
}
