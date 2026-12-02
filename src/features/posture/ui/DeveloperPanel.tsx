import { METRIC_INFO, METRIC_NAMES, type MetricName } from '../domain/metrics';
import type { EngineSnapshot } from '../engine';

interface Props {
  snapshot: EngineSnapshot;
  disabled: readonly MetricName[];
  onToggleMetric: (name: MetricName, on: boolean) => void;
}

const fmt = (n: number | undefined, d = 3) => (n === undefined ? '—' : n.toFixed(d));

/** Live view of what the detector sees. Useful for debugging, and for curious reviewers. */
export function DeveloperPanel({ snapshot, disabled, onToggleMetric }: Props) {
  const cal = snapshot.calibration;
  return (
    <section className="card developer">
      <h2>Developer view</h2>
      <dl className="developer__stats">
        <dt>Model</dt>
        <dd>
          {snapshot.model} · {snapshot.delegate} · hands {snapshot.handTracking ? 'on' : 'off'}
        </dd>
        <dt>Rate</dt>
        <dd>{snapshot.fps.toFixed(1)} fps</dd>
        <dt>Light</dt>
        <dd>{snapshot.brightness.toFixed(0)} / 255</dd>
        <dt>Camera view</dt>
        <dd>{snapshot.view}</dd>
        <dt>Calibration</dt>
        <dd>
          {cal
            ? `${cal.quality}${cal.headOnly ? ', head only' : ''}, ${Object.keys(cal.thresholds).length} measurements, ${cal.corrections.length} corrections`
            : 'none'}
        </dd>
      </dl>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Use</th>
              <th>Measurement</th>
              <th>Now</th>
              <th>Baseline</th>
              <th>Alert at</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            {METRIC_NAMES.map((name) => {
              const learned = cal?.thresholds[name];
              const on = !disabled.includes(name);
              const score = snapshot.monitor.scores[name];
              const active = on && learned !== undefined;
              return (
                <tr key={name} className={active ? '' : 'off'}>
                  <td>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) => onToggleMetric(name, e.target.checked)}
                      aria-label={`Use ${METRIC_INFO[name].label}`}
                    />
                  </td>
                  <td>{METRIC_INFO[name].label}</td>
                  <td>{fmt(snapshot.monitor.smoothed[name] ?? snapshot.latest[name])}</td>
                  <td>{fmt(cal?.baseline[name])}</td>
                  <td>
                    {learned !== undefined
                      ? `+${fmt(learned)}`
                      : cal?.rejected.includes(name)
                        ? 'not useful'
                        : '—'}
                  </td>
                  <td className={active && (score ?? 0) >= 1 ? 'bad' : ''}>{fmt(score, 2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Log</summary>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(snapshot.log.join('\n'))}
        >
          Copy log
        </button>
        <ol className="developer__log">
          {snapshot.log.map((line, i) => (
            <li key={`${i}-${line}`}>{line}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
