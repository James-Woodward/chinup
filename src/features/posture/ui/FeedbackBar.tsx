import type { FeedbackKind } from '../domain/feedback';
import type { EngineSnapshot } from '../engine';

interface Props {
  snapshot: EngineSnapshot;
  onFeedback: (kind: FeedbackKind) => void;
  /** Forget every correction (after the user confirms). */
  onReset: () => void;
  /** Help page for wrong alerts; opens in a new tab so monitoring continues. */
  helpHref?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Teach as you go": each click saves a labelled example and the thresholds are re-learned. */
export function FeedbackBar({ snapshot, onFeedback, onReset, helpHref }: Props) {
  if (snapshot.phase !== 'monitoring') return null;
  const { status } = snapshot.monitor;
  const corrections = snapshot.calibration?.corrections ?? [];
  const taught = corrections.length;
  const slouches = corrections.filter((c) => c.kind === 'missed-slouch').length;
  const fine = taught - slouches;
  // Corrections need a clear, current view of the person; otherwise the values are stale.
  const canSee = status === 'good' || status === 'drifting' || status === 'slouching';
  const alerting = status === 'slouching' || status === 'drifting';
  const note = snapshot.feedbackNote;
  const hint = canSee
    ? 'Use these when an alert is wrong, or when you’re slouching and it didn’t notice. It learns from each click.'
    : 'Feedback is available when I can see you clearly.';
  return (
    <section className="card feedback" aria-labelledby="feedback-title">
      <h2 id="feedback-title">Is it getting it right?</h2>
      <div className="feedback__buttons">
        <button onClick={() => onFeedback('false-alarm')} disabled={!canSee || !alerting}>
          👍 That was fine
        </button>
        <button onClick={() => onFeedback('missed-slouch')} disabled={!canSee || alerting}>
          👎 I’m slouching
        </button>
      </div>
      {note && canSee ? (
        <div className={`feedback__note feedback__note--${note.tone}`} role="status">
          <strong>{note.title}</strong>
          <p>{note.text}</p>
          {note.changes.length > 0 && (
            <ul>
              {note.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="hint">{hint}</p>
      )}
      {helpHref && (
        <p className="feedback__help">
          <a href={helpHref} target="_blank" rel="noopener">
            Alerts not right? See tips
          </a>
        </p>
      )}
      {taught > 0 && (
        // Only clicks it actually learned from are kept, so this counts lessons, not presses.
        <p className="feedback__taught">
          Learned from your clicks: {slouches === 1 ? '1 slouch' : `${slouches} slouches`},{' '}
          {plural(fine, 'fine posture')}.{' '}
          <button
            type="button"
            className="feedback__reset"
            onClick={() => {
              if (window.confirm(`Forget all ${taught} and go back to your calibration?`))
                onReset();
            }}
          >
            Forget them
          </button>
        </p>
      )}
    </section>
  );
}
