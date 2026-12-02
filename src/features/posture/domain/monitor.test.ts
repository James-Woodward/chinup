import { describe, expect, it } from 'vitest';
import type { Calibration } from './calibration';
import type { Framing, Metrics } from './metrics';
import {
  HAND_SETTLE_MS,
  NO_PERSON_AFTER_MS,
  initialMonitorState,
  step,
  type Frame,
  type MonitorSettings,
} from './monitor';

const calibration: Calibration = {
  baseline: { lean: 100 },
  thresholds: { lean: 0.05 },
  rejected: [],
  quality: 'good',
  createdAt: 0,
  headOnly: false,
  samples: { good: [], natural: [], slouch: [] },
  corrections: [],
};
const settings: MonitorSettings = { alertDelayMs: 3000, sensitivity: 1, disabled: new Set() };
const framing: Framing = {
  head: true,
  shoulders: true,
  hips: false,
  handNearFace: false,
  shouldersAtEdge: false,
};

const frame = (now: number, metrics: Metrics | null, extra: Partial<Frame> = {}): Frame => ({
  now,
  metrics,
  framing: metrics ? framing : null,
  brightness: 120,
  ...extra,
});

/** Feed frames every 100 ms from `from` to `to` (exclusive) and collect alerts. */
function run(
  state = initialMonitorState(),
  from: number,
  to: number,
  metrics: Metrics | null,
  extra = {},
) {
  const alerts: { at: number; kind: string }[] = [];
  for (let t = from; t < to; t += 100) {
    const r = step(state, frame(t, metrics, extra), calibration, settings);
    state = r.state;
    if (r.alert) alerts.push({ at: t, kind: r.alert });
  }
  return { state, alerts };
}

const upright = { lean: 100 };
const slouched = { lean: 110 };

describe('monitor', () => {
  it('stays good while upright', () => {
    const { state, alerts } = run(undefined, 0, 10_000, upright);
    expect(state.status).toBe('good');
    expect(alerts).toEqual([]);
  });

  it('drifts first, then alerts once the slouch is held for the alert delay', () => {
    const early = run(undefined, 0, 2000, slouched);
    expect(early.state.status).toBe('drifting');
    expect(early.alerts).toEqual([]);

    const later = run(early.state, 2000, 5000, slouched);
    expect(later.state.status).toBe('slouching');
    expect(later.alerts).toHaveLength(1);
    expect(later.alerts[0]!.at).toBeGreaterThanOrEqual(3000);
  });

  it('alerts again for every new slouch, even shortly after the last one', () => {
    let { state } = run(undefined, 0, 5000, slouched);
    ({ state } = run(state, 5000, 8000, upright));
    const second = run(state, 8000, 13_000, slouched);
    expect(second.alerts.map((a) => a.kind)).toEqual(['alert']);
  });

  it('reminds every minute while the slouch continues', () => {
    const { alerts } = run(undefined, 0, 70_000, slouched);
    expect(alerts.map((a) => a.kind)).toEqual(['alert', 'reminder']);
  });

  it('pauses while a hand is near the face, and briefly after', () => {
    const handUp = { framing: { ...framing, handNearFace: true } };
    let { state } = run(undefined, 0, 2000, slouched, handUp);
    expect(state.status).toBe('paused');
    expect(state.badSince).toBeNull();

    const right = step(state, frame(2000, slouched), calibration, settings);
    expect(right.state.status).toBe('paused');
    state = run(right.state, 2100 + HAND_SETTLE_MS, 2200 + HAND_SETTLE_MS, upright).state;
    expect(state.status).toBe('good');
  });

  it('holds through brief detection dropouts, then reports no one / too dark', () => {
    let { state } = run(undefined, 0, 1000, upright);
    state = step(state, frame(1500, null), calibration, settings).state;
    expect(state.status).toBe('good');

    state = step(state, frame(1000 + NO_PERSON_AFTER_MS + 100, null), calibration, settings).state;
    expect(state.status).toBe('no-person');
    state = step(state, frame(5000, null, { brightness: 10 }), calibration, settings).state;
    expect(state.status).toBe('too-dark');
  });

  it('respects metrics the user switched off', () => {
    const off: MonitorSettings = { ...settings, disabled: new Set(['lean']) };
    let state = initialMonitorState();
    for (let t = 0; t < 10_000; t += 100)
      state = step(state, frame(t, slouched), calibration, off).state;
    expect(state.status).toBe('good');
  });
});
