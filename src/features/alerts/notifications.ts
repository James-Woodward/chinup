export type NotificationState = NotificationPermission | 'unsupported';

export const notificationState = (): NotificationState =>
  'Notification' in window ? Notification.permission : 'unsupported';

export async function requestNotifications(): Promise<NotificationState> {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

/** One notification at a time: a new alert replaces the previous one instead of stacking up. */
export function notify(title: string, body: string) {
  if (notificationState() !== 'granted') return;
  const options: NotificationOptions & { renotify?: boolean } = {
    body,
    tag: 'anti-sloucher',
    renotify: true,
  };
  const n = new Notification(title, options);
  n.addEventListener('click', () => {
    window.focus();
    n.close();
  });
}
