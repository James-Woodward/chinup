/**
 * When to alert. Called only while the user is in a confirmed slouch
 * (already held for the "alert after" delay, which is what prevents nagging).
 *
 * - Every new slouch episode alerts, no matter how recent the last alert was.
 * - Staying slouched repeats the alert as a reminder every REMINDER_MS.
 */
export const REMINDER_MS = 60_000;

export interface AlertState {
  /** Has the current slouch episode already alerted? Reset when posture recovers. */
  episodeAlerted: boolean;
  lastAlertAt: number;
}

export function decideAlert(state: AlertState, now: number): 'alert' | 'reminder' | null {
  if (!state.episodeAlerted) return 'alert';
  if (now - state.lastAlertAt >= REMINDER_MS) return 'reminder';
  return null;
}
