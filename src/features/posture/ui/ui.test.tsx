import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EngineSnapshot } from '../engine';
import type { FeedbackKind } from '../domain/feedback';
import { initialMonitorState } from '../domain/monitor';
import type { Framing } from '../domain/metrics';
import { guessHeadOnly } from '../domain/calibration';
import { CalibrationGuide, FramingBadges, type GuideChoices } from './CalibrationGuide';
import { FeedbackBar } from './FeedbackBar';
import { StatusCard } from './StatusCard';

const snapshot = (patch: Partial<EngineSnapshot> = {}): EngineSnapshot => ({
  phase: 'monitoring',
  error: null,
  monitor: initialMonitorState(),
  calibration: {
    baseline: {},
    thresholds: {},
    rejected: [],
    quality: 'good',
    createdAt: 0,
    headOnly: false,
    samples: { good: [], natural: [], slouch: [] },
    corrections: [],
  },
  calibrationStep: null,
  calibrationNote: null,
  detectionProblem: null,
  framing: {
    head: true,
    shoulders: true,
    hips: false,
    handNearFace: false,
    shouldersAtEdge: false,
  },
  view: 'front',
  latest: {},
  brightness: 120,
  fps: 10,
  delegate: 'GPU',
  model: 'MediaPipe Pose full',
  handTracking: true,
  cameraLabel: 'Test cam',
  feedbackNote: null,
  log: [],
  ...patch,
});

describe('<StatusCard />', () => {
  it('tells the user exactly what to fix when slouching', () => {
    render(
      <StatusCard
        snapshot={snapshot({
          monitor: { ...initialMonitorState(), status: 'slouching', worst: 'lean' },
        })}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Slouching' })).toBeInTheDocument();
    expect(screen.getByText(/Sit back/)).toBeInTheDocument();
  });
});

const framingWith = (patch: Partial<Framing>): Framing => ({
  head: true,
  shoulders: true,
  hips: false,
  handNearFace: false,
  shouldersAtEdge: false,
  ...patch,
});

const choices: GuideChoices = { setup: 'desk', headOnly: false, mode: 'manual' };

function renderGuide(
  patch: Partial<EngineSnapshot>,
  overrides: Partial<Parameters<typeof CalibrationGuide>[0]> = {},
) {
  const props = {
    snapshot: snapshot(patch),
    choices,
    onChoicesChange: vi.fn<(c: Partial<GuideChoices>) => void>(),
    onStart: vi.fn<() => void>(),
    onNext: vi.fn<() => void>(),
    onCancel: vi.fn<() => void>(),
    ...overrides,
  };
  render(<CalibrationGuide {...props} />);
  return props;
}

describe('<FramingBadges />', () => {
  it('shows clearly when the shoulders are cut off at the edge of the picture', () => {
    render(<FramingBadges framing={framingWith({ shouldersAtEdge: true })} headOnly={false} />);
    expect(screen.getByText(/Shoulders at the edge/)).toHaveClass('badge--edge');
    expect(screen.getByText(/edge of the picture/)).toBeInTheDocument();
  });

  it("doesn't nag about shoulders in head-only mode", () => {
    render(<FramingBadges framing={framingWith({ shoulders: false })} headOnly />);
    expect(screen.getByText('✓ Head')).toHaveClass('badge--ok');
    expect(screen.getByText('Head-only mode')).toBeInTheDocument();
    expect(screen.queryByText(/Move back/)).not.toBeInTheDocument();
  });
});

describe('guessHeadOnly', () => {
  it('guesses head-only unless the shoulders are clearly in the picture', () => {
    expect(guessHeadOnly(framingWith({}))).toBe(false);
    expect(guessHeadOnly(framingWith({ shoulders: false }))).toBe(true);
    expect(guessHeadOnly(framingWith({ shouldersAtEdge: true }))).toBe(true);
  });
});

describe('<CalibrationGuide />', () => {
  it('shows how to sit for the chosen setup, and passes on the user’s choices', async () => {
    const props = renderGuide({ phase: 'guide' });
    expect(screen.getByRole('img', { name: /monitor an arm’s length away/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Laptop/ }));
    expect(props.onChoicesChange).toHaveBeenLastCalledWith({ setup: 'laptop' });
    await userEvent.click(screen.getByRole('radio', { name: 'Only my head' }));
    expect(props.onChoicesChange).toHaveBeenLastCalledWith({ headOnly: true });
    await userEvent.click(screen.getByRole('radio', { name: /Automatic/ }));
    expect(props.onChoicesChange).toHaveBeenLastCalledWith({ mode: 'auto' });
    await userEvent.click(screen.getByRole('button', { name: 'Start calibration' }));
    expect(props.onStart).toHaveBeenCalledOnce();
  });

  it('gives laptop-specific advice', () => {
    renderGuide({ phase: 'guide' }, { choices: { ...choices, setup: 'laptop' } });
    expect(screen.getByRole('img', { name: /laptop raised on a stand/ })).toBeInTheDocument();
    expect(screen.getByText(/If you tilt or move the laptop later/)).toBeInTheDocument();
  });

  it('step by step: waits for Next, with a picture of what to do', async () => {
    const step = {
      key: 'prepSlouch' as const,
      mode: 'manual' as const,
      remainingMs: null,
      totalRemainingMs: null,
    };
    const props = renderGuide({ phase: 'calibrating', calibrationStep: step });
    expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Slouching/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(props.onNext).toHaveBeenCalledOnce();
  });

  it('shows a countdown and a typing box during "work as usual"', () => {
    const step = {
      key: 'natural' as const,
      mode: 'auto' as const,
      remainingMs: 4200,
      totalRemainingMs: 10_000,
    };
    renderGuide({ phase: 'calibrating', calibrationStep: step });
    expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Type anything/)).toHaveFocus();
  });
});

describe('<FeedbackBar />', () => {
  it('links to help for wrong alerts, in a new tab so monitoring continues', () => {
    render(
      <FeedbackBar
        snapshot={snapshot()}
        onFeedback={() => {}}
        onReset={() => {}}
        helpHref="/tips.html#false-alerts"
      />,
    );
    const link = screen.getByRole('link', { name: 'Alerts not right? See tips' });
    expect(link).toHaveAttribute('href', '/tips.html#false-alerts');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('offers "That was fine" only while alerting', async () => {
    const onFeedback = vi.fn<(kind: FeedbackKind) => void>();
    const { rerender } = render(
      <FeedbackBar snapshot={snapshot()} onFeedback={onFeedback} onReset={() => {}} />,
    );
    expect(screen.getByRole('button', { name: /That was fine/ })).toBeDisabled();

    rerender(
      <FeedbackBar
        snapshot={snapshot({
          monitor: { ...initialMonitorState(), status: 'slouching', worst: 'lean' },
        })}
        onFeedback={onFeedback}
        onReset={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /That was fine/ }));
    expect(onFeedback).toHaveBeenCalledWith('false-alarm');
  });

  it('disables both buttons while paused, since the values would be stale', () => {
    render(
      <FeedbackBar
        snapshot={snapshot({ monitor: { ...initialMonitorState(), status: 'paused' } })}
        onFeedback={() => {}}
        onReset={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /That was fine/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /I’m slouching/ })).toBeDisabled();
    expect(screen.getByText(/when I can see you clearly/)).toBeInTheDocument();
  });

  it('offers to reset corrections only once there are some, and asks first', async () => {
    const onReset = vi.fn<() => void>();
    const { rerender } = render(
      <FeedbackBar snapshot={snapshot()} onFeedback={() => {}} onReset={onReset} />,
    );
    expect(screen.queryByRole('button', { name: 'Forget them' })).not.toBeInTheDocument();

    const base = snapshot().calibration!;
    const taught = {
      ...base,
      corrections: [{ kind: 'missed-slouch' as const, at: 1, frames: [{ faceForward: 0.6 }] }],
    };
    rerender(
      <FeedbackBar
        snapshot={snapshot({ calibration: taught })}
        onFeedback={() => {}}
        onReset={onReset}
      />,
    );
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    expect(
      screen.getByText(/Learned from your clicks: 1 slouch, 0 fine postures/),
    ).toBeInTheDocument();
    const reset = screen.getByRole('button', { name: 'Forget them' });
    await userEvent.click(reset);
    expect(onReset).not.toHaveBeenCalled();
    await userEvent.click(reset);
    expect(onReset).toHaveBeenCalledOnce();
    confirm.mockRestore();
  });

  it('shows clearly, in green, what a click improved', () => {
    render(
      <FeedbackBar
        snapshot={snapshot({
          feedbackNote: {
            tone: 'success',
            title: '✓ Learning improved',
            text: 'I’ll catch that slouch next time.',
            changes: ['Now also watching: head angle (eyes to nose)'],
          },
        })}
        onFeedback={() => {}}
        onReset={() => {}}
      />,
    );
    const note = screen.getByRole('status');
    expect(note).toHaveClass('feedback__note--success');
    expect(note).toHaveTextContent('✓ Learning improved');
    expect(screen.getByRole('listitem')).toHaveTextContent('Now also watching: head angle');
  });
});
