/**
 * Development-only UI preview (http://localhost:5173/preview.html): renders camera-dependent
 * screens with sample data, so layouts can be checked without a webcam. Not part of the build.
 * ?step=<calibration step>, ?setup=laptop, ?head=1, or ?panel=settings for the settings card.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../app/global.css';
import { playSound, unlockAudio } from '../features/alerts';
import { SettingsPanel } from '../features/settings/SettingsPanel';
import { DEFAULT_SETTINGS, type Settings } from '../features/settings/settings';
import type { CalibrationStepKey } from '../features/posture/domain/calibration';
import { initialMonitorState } from '../features/posture/domain/monitor';
import type { EngineSnapshot } from '../features/posture/engine';
import {
  CalibrationGuide,
  FramingBadges,
  type GuideChoices,
} from '../features/posture/ui/CalibrationGuide';

const base: EngineSnapshot = {
  phase: 'guide',
  error: null,
  monitor: initialMonitorState(),
  calibration: null,
  calibrationStep: null,
  calibrationNote: null,
  detectionProblem: query().get('problem')
    ? 'Pose detection isn’t working in this browser, so nothing can be measured. Try Chrome or Edge, or send this message to the developer. (TypeError: sample error)'
    : null,
  framing: { head: true, shoulders: true, hips: false, handNearFace: false, shouldersAtEdge: true },
  view: 'front',
  latest: {},
  brightness: 120,
  fps: 10,
  delegate: 'GPU',
  model: 'MediaPipe Pose full',
  handTracking: true,
  cameraLabel: 'Preview',
  feedbackNote: null,
  log: [],
};

function query() {
  return new URLSearchParams(location.search);
}

const STEPS: { key: CalibrationStepKey; waiting: boolean }[] = [
  { key: 'prepGood', waiting: true },
  { key: 'good', waiting: false },
  { key: 'prepNatural', waiting: true },
  { key: 'natural', waiting: false },
  { key: 'prepSlouch', waiting: true },
  { key: 'slouch', waiting: false },
];

// oxlint-disable-next-line react/only-export-components -- a standalone page entry, never hot-swapped into the app
function Preview() {
  const params = new URLSearchParams(location.search);
  const stepParam = params.get('step');
  const [choices, setChoices] = useState<GuideChoices>({
    setup: params.get('setup') === 'laptop' ? 'laptop' : 'desk',
    headOnly: params.get('head') === '1',
    mode: 'manual',
  });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const step = STEPS.find((s) => s.key === stepParam);
  const snapshot: EngineSnapshot = step
    ? {
        ...base,
        phase: 'calibrating',
        calibrationStep: {
          key: step.key,
          mode: choices.mode,
          remainingMs: step.waiting ? null : 2400,
          totalRemainingMs: choices.mode === 'auto' ? 12_000 : null,
        },
      }
    : base;

  return (
    <div className="app">
      <header className="app__header">
        <span className="logo">⌇</span>
        <h1>Anti-Sloucher</h1>
        <span className="privacy-pill">UI preview</span>
      </header>
      {params.get('panel') === 'settings' ? (
        <main className="layout">
          <div className="stage" />
          <aside className="sidebar">
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              notifications="default"
              onEnableNotifications={() => {}}
              onTestAlert={() => {}}
              onPreviewSound={(id, volume) => {
                unlockAudio();
                playSound(id, volume);
              }}
              onRecalibrate={() => {}}
              canRecalibrate
            />
          </aside>
        </main>
      ) : (
        <main className="layout layout--guide">
          <div className="stage" style={{ aspectRatio: '4 / 3' }}>
            <FramingBadges framing={snapshot.framing} headOnly={choices.headOnly} />
            {snapshot.detectionProblem && (
              <p className="stage__problem" role="alert">
                {snapshot.detectionProblem}
              </p>
            )}
          </div>
          <CalibrationGuide
            snapshot={snapshot}
            choices={choices}
            onChoicesChange={(patch) => setChoices((c) => ({ ...c, ...patch }))}
            onStart={() => {}}
            onNext={() => {}}
            onCancel={() => {}}
          />
        </main>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
