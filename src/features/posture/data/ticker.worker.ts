// Timers inside a worker are throttled far less than timers in a hidden tab,
// which keeps posture checks running while the user works in other apps.
let timer: ReturnType<typeof setInterval> | undefined;

self.addEventListener('message', (event: MessageEvent<number | null>) => {
  if (timer !== undefined) clearInterval(timer);
  timer =
    event.data === null
      ? undefined
      : // A worker's postMessage goes to its own page; there is no target origin to pass.
        // oxlint-disable-next-line unicorn/require-post-message-target-origin
        setInterval(() => self.postMessage(0), event.data);
});
