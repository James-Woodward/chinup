import { METRIC_INFO } from '../domain/metrics';
import type { MonitorStatus } from '../domain/monitor';
import type { EngineSnapshot } from '../engine';

const LABELS: Record<MonitorStatus, { title: string; body?: string }> = {
  good: { title: 'Good posture', body: 'Keep it up. I’ll let you know if you start to slouch.' },
  drifting: { title: 'Drifting…', body: 'Starting to slouch. Sit back up before the alert.' },
  slouching: { title: 'Slouching' },
  paused: { title: 'Paused', body: 'Hand near your face. I’ll resume when it’s down.' },
  'no-person': { title: 'Can’t see you', body: 'Make sure your head and shoulders are in view.' },
  'too-dark': { title: 'Too dark', body: 'Add a little light so I can see you.' },
};

export function StatusCard({ snapshot }: { snapshot: EngineSnapshot }) {
  if (snapshot.phase !== 'monitoring') return null;
  const { status, worst } = snapshot.monitor;
  const label = LABELS[status];
  const body = status === 'slouching' && worst ? METRIC_INFO[worst].advice : label.body;
  return (
    <section className={`status-card status-card--${status}`} aria-live="polite">
      <h2>{label.title}</h2>
      {body && <p>{body}</p>}
      {snapshot.calibrationNote && <p className="status-card__note">{snapshot.calibrationNote}</p>}
    </section>
  );
}
