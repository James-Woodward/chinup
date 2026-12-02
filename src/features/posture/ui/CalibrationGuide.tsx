import { useEffect, useRef } from 'react';
import type { CalibrationMode, CalibrationStepKey, CameraSetup } from '../domain/calibration';
import type { Framing } from '../domain/metrics';
import type { EngineSnapshot } from '../engine';
import { SetupIllustration, StepIllustration, type StepPose } from './illustrations';
import { SETUP_TIPS } from './setupTips';

interface StepText {
  title: string;
  /** Automatic mode, or the recording itself. */
  body: string;
  /** Step by step, while waiting for Next. */
  manual?: string;
  pose: StepPose;
}

const STEP_TEXT: Record<CalibrationStepKey, StepText> = {
  prepGood: {
    title: 'Step 1 of 3 · Good posture',
    body: 'Get into your best posture, like the picture.',
    manual: 'Sit like the picture. Press Next when you’re ready, then hold still for 3 seconds.',
    pose: 'good',
  },
  good: { title: 'Step 1 of 3 · Good posture', body: 'Hold your good posture…', pose: 'good' },
  prepNatural: {
    title: 'Step 2 of 3 · Work as usual',
    body: 'Next: work as usual.',
    manual:
      'Next, type and look around the screen for 10 seconds, the way you normally work. Press Next to start.',
    pose: 'work',
  },
  natural: {
    title: 'Step 2 of 3 · Work as usual',
    body: 'Type in the box below and look around the screen, the way you normally do.',
    pose: 'work',
  },
  prepSlouch: {
    title: 'Step 3 of 3 · Your slouch',
    body: 'Now slouch the way you usually do…',
    manual:
      'Slouch the way you usually do, like the picture. Press Next once you’re slouching, then hold it for 3 seconds.',
    pose: 'slouch',
  },
  slouch: { title: 'Step 3 of 3 · Your slouch', body: '…and hold that slouch.', pose: 'slouch' },
};

/**
 * What the camera sees, as large badges over the video, where the user looks while adjusting
 * the camera. In head-only mode the shoulders aren't checked (the model invents them anyway).
 */
export function FramingBadges({ framing, headOnly }: { framing: Framing; headOnly: boolean }) {
  const shoulders = !framing.shoulders ? 'missing' : framing.shouldersAtEdge ? 'edge' : 'ok';
  let advice: string | null = null;
  if (!framing.head) advice = 'Make sure your face is in the picture.';
  else if (!headOnly && shoulders === 'missing')
    advice = 'Move back or tilt the camera so your head and both shoulders are in view.';
  else if (!headOnly && shoulders === 'edge')
    advice =
      'Your shoulders are at the edge of the picture. Move the camera back or a little lower so they’re fully in view.';
  return (
    <div className="framing" aria-live="polite">
      <ul className="framing__badges" aria-label="What the camera sees">
        <li className={`badge badge--${framing.head ? 'ok' : 'missing'}`}>
          {framing.head ? '✓' : '✗'} Head
        </li>
        {headOnly ? (
          <li className="badge badge--neutral">Head-only mode</li>
        ) : (
          <li className={`badge badge--${shoulders}`}>
            {shoulders === 'ok' ? '✓' : shoulders === 'edge' ? '!' : '✗'} Shoulders
            {shoulders === 'edge' && ' at the edge'}
          </li>
        )}
      </ul>
      {advice && <p className="framing__advice">{advice}</p>}
    </div>
  );
}

/** A small radio group that looks like a two-way switch. */
function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div className="choice__options">
        {options.map((o) => (
          <label key={o.value} className={o.value === value ? 'is-selected' : ''}>
            <input
              type="radio"
              name={name}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const SETUP_OPTIONS = [
  { value: 'desk', label: '🖥️ Desk monitor' },
  { value: 'laptop', label: '💻 Laptop' },
] as const;
const SHOULDER_OPTIONS = [
  { value: 'both', label: 'Head and shoulders' },
  { value: 'head', label: 'Only my head' },
] as const;
const MODE_OPTIONS = [
  { value: 'manual', label: 'Step by step' },
  { value: 'auto', label: 'Automatic (22 s)' },
] as const;

export interface GuideChoices {
  setup: CameraSetup;
  headOnly: boolean;
  mode: CalibrationMode;
}

interface Props {
  snapshot: EngineSnapshot;
  choices: GuideChoices;
  onChoicesChange: (patch: Partial<GuideChoices>) => void;
  onStart: () => void;
  /** Step by step: the user is ready for the next recording. */
  onNext: () => void;
  onCancel: () => void;
}

export function CalibrationGuide({
  snapshot,
  choices,
  onChoicesChange,
  onStart,
  onNext,
  onCancel,
}: Props) {
  const typeBox = useRef<HTMLTextAreaElement>(null);
  const step = snapshot.phase === 'calibrating' ? snapshot.calibrationStep : null;

  useEffect(() => {
    if (step?.key === 'natural') typeBox.current?.focus();
  }, [step?.key]);

  if (step) {
    const text = STEP_TEXT[step.key];
    const waiting = step.remainingMs === null;
    return (
      <section className="guide card" aria-labelledby="guide-title">
        <p className="guide__step">{text.title}</p>
        <div className="guide__run">
          <StepIllustration pose={text.pose} />
          <div>
            <p id="guide-title" className="guide__now">
              {waiting ? (text.manual ?? text.body) : text.body}
            </p>
            {waiting ? (
              <button className="primary large" onClick={onNext}>
                Next
              </button>
            ) : (
              <p className="guide__count" aria-live="assertive">
                {Math.ceil(step.remainingMs! / 1000)}
              </p>
            )}
          </div>
        </div>
        {step.key === 'natural' && (
          <textarea
            ref={typeBox}
            className="guide__type"
            rows={2}
            placeholder="Type anything here, the way you normally would…"
          />
        )}
        {step.totalRemainingMs !== null && (
          <progress
            max={22}
            value={22 - step.totalRemainingMs / 1000}
            aria-label="Calibration progress"
          />
        )}
        <div className="guide__actions">
          <button onClick={onCancel}>Cancel</button>
        </div>
      </section>
    );
  }

  const tips = SETUP_TIPS[choices.setup];
  return (
    <section className="guide card" aria-labelledby="guide-title">
      <h2 id="guide-title">Set up your good posture</h2>
      <Choice
        legend="Where’s your camera?"
        name="setup"
        value={choices.setup}
        options={SETUP_OPTIONS}
        onChange={(setup) => onChoicesChange({ setup })}
      />
      <div className="guide__how">
        <SetupIllustration setup={choices.setup} />
        <ol className="guide__tips">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ol>
      </div>
      {choices.setup === 'laptop' && (
        <p className="hint">
          Calibrate at the screen tilt you’ll use. If you tilt or move the laptop later,
          recalibrate.
        </p>
      )}
      <Choice
        legend="Shoulders in the picture?"
        name="shoulders"
        value={choices.headOnly ? 'head' : 'both'}
        options={SHOULDER_OPTIONS}
        onChange={(v) => onChoicesChange({ headOnly: v === 'head' })}
      />
      <p className="hint">
        {choices.headOnly
          ? 'I’ll watch your head (forward, down, tilt) and ignore the shoulders.'
          : 'The dots on the video should sit on your shoulders, not your jaw.'}
      </p>
      <Choice
        legend="Calibration"
        name="mode"
        value={choices.mode}
        options={MODE_OPTIONS}
        onChange={(mode) => onChoicesChange({ mode })}
      />
      <p className="hint">
        3 short recordings: good posture · working as usual · your slouch.{' '}
        {choices.mode === 'manual' ? 'You press Next before each.' : 'A chime says when to switch.'}
      </p>
      {snapshot.calibrationNote && <p className="guide__note">{snapshot.calibrationNote}</p>}
      <div className="guide__actions">
        <button className="primary large" onClick={onStart}>
          Start calibration
        </button>
        {snapshot.calibration && <button onClick={onCancel}>Cancel</button>}
      </div>
    </section>
  );
}
