// One place to ask "what time is it?". Tests and tools/replay.js set a fake
// time so that results do not depend on when you run them.
// Always use clock.now() in server code, never Date.now() directly.
let fakeNow = null;
let offsetMs = 0;

export const clock = {
  now() {
    return fakeNow ?? Date.now() + offsetMs;
  },
  /** Freeze time at this instant (milliseconds since 1970). Used by tests and the replay tool. */
  setFake(ms) {
    if (!Number.isFinite(ms)) throw new Error('setFake needs a number of milliseconds');
    fakeNow = ms;
  },
  /** Let time run normally, but starting from this instant. Used by `npm run demo`. */
  startAt(ms) {
    if (!Number.isFinite(ms)) throw new Error('startAt needs a number of milliseconds');
    fakeNow = null;
    offsetMs = ms - Date.now();
  },
  clearFake() {
    fakeNow = null;
    offsetMs = 0;
  },
};
