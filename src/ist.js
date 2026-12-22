// Date and time helpers for India Standard Time (IST, UTC+05:30).
// India has no daylight saving, so a fixed offset is correct.
// These helpers never depend on the time zone of the computer running the code.
const IST_OFFSET_MS = 330 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parts of an instant as seen on a clock in India. */
export function istParts(ms) {
  const d = new Date(ms + IST_OFFSET_MS);
  return {
    date: d.toISOString().slice(0, 10),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: WEEKDAYS[d.getUTCDay()],
  };
}

/** The instant (ms since 1970) when the given IST date and hour begin. */
export function istMs(dateStr, hour = 0, minute = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, minute) - IST_OFFSET_MS;
}

/** 'Mon' ... 'Sun' for a YYYY-MM-DD date. */
export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** True only for real calendar dates written as YYYY-MM-DD. */
export function isValidDate(dateStr) {
  const m = DATE_RE.exec(String(dateStr ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** Whole days from date a to date b (both YYYY-MM-DD). */
export function daysBetween(a, b) {
  return Math.round((istMs(b) - istMs(a)) / 86_400_000);
}

/** ISO 8601 text in IST, for example 2026-12-17T10:10:00+05:30. */
export function toIstIso(ms) {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 19) + '+05:30';
}
