/** Reminders are not in the Realtime publication, so visible screens re-read them. */
export const REMINDER_REFRESH_MS = 20_000;

type Timers = {
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
};

const realTimers: Timers = {
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
};

/** Calls refresh on an interval, only while the screen is focused and the app in front. */
export function createPoller(refresh: () => void, timers: Timers = realTimers, intervalMs = REMINDER_REFRESH_MS) {
  let focused = false;
  let active = true;
  let timer: unknown = null;

  function sync() {
    const run = focused && active;
    if (run && timer === null) timer = timers.setInterval(refresh, intervalMs);
    if (!run && timer !== null) {
      timers.clearInterval(timer);
      timer = null;
    }
  }

  return {
    setFocused(value: boolean) {
      focused = value;
      sync();
    },
    setActive(value: boolean) {
      active = value;
      sync();
    },
  };
}
