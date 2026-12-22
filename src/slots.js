// Slots: one-hour blocks that customers can book on a pitch.
// Rules: booking-rules.md sections 1 and 3.
import { getPitch } from './venues.js';
import { priceFor } from './pricing.js';
import { daysBetween, istMs, istParts, isValidDate, weekdayOf } from './ist.js';

const SLOT_ID_RE = /^([A-Z]+-[A-Z]\d)-(\d{4}-\d{2}-\d{2})-(\d{2})$/;
const MIN_NOTICE_MS = 60 * 60 * 1000;
const MAX_DAYS_AHEAD = 14;

const hh = (hour) => `${String(hour).padStart(2, '0')}:00`;

export function makeSlotId(pitchId, date, hour) {
  return `${pitchId}-${date}-${String(hour).padStart(2, '0')}`;
}

/** Splits 'VN-C1-2026-12-19-18' into its parts. Returns null if the text or the pitch is unknown. */
export function parseSlotId(slotId) {
  const m = SLOT_ID_RE.exec(String(slotId ?? ''));
  if (!m) return null;
  const pitch = getPitch(m[1]);
  if (!pitch) return null;
  return { slotId: m[0], pitch, date: m[2], hour: Number(m[3]) };
}

/** Start hours (IST) of the slots that exist for a pitch on a date. */
export function openHours(pitch, date) {
  if (!isValidDate(date)) return [];
  const { venue } = pitch;
  if (venue.closedDays.includes(weekdayOf(date))) return [];
  const open = Number(venue.opens.slice(0, 2));
  const lateDays = venue.lateClose?.days ?? [];
  const closeText = lateDays.includes(weekdayOf(date)) ? venue.lateClose.closes : venue.closes;
  const close = Number(closeText.slice(0, 2));
  const hours = [];
  for (let h = open; h < close; h++) hours.push(h);
  return hours;
}

export function slotExists(slot) {
  return openHours(slot.pitch, slot.date).includes(slot.hour);
}

/** When the slot starts, in milliseconds since 1970. */
export function slotStartMs(date, hour) {
  return istMs(date, hour);
}

/** True if a free slot may be held right now (section 3: notice and how far ahead). */
export function isBookable(date, hour, now) {
  return slotStartMs(date, hour) - now >= MIN_NOTICE_MS && daysBetween(istParts(now).date, date) <= MAX_DAYS_AHEAD;
}

/** The slot grid for one pitch on one date, as returned by GET /api/slots. */
export async function gridFor(db, pitch, date, now) {
  const rows = db.prepare(
    `SELECT slot_id, status FROM holds
     WHERE pitch_id = ? AND slot_id LIKE ? AND (status = 'confirmed' OR (status = 'active' AND expires_at > ?))`,
  ).all(pitch.id, `${pitch.id}-${date}-%`, now);
  const state = new Map();
  for (const row of rows) {
    if (row.status === 'confirmed' || state.get(row.slot_id) === 'booked') state.set(row.slot_id, 'booked');
    else state.set(row.slot_id, 'held');
  }

  const slots = [];
  for (const hour of openHours(pitch, date)) {
    const slotId = makeSlotId(pitch.id, date, hour);
    const status = state.get(slotId) ?? (isBookable(date, hour, now) ? 'free' : 'closed');
    slots.push({ slotId, start: hh(hour), end: hh(hour + 1), pricePaise: await priceFor(pitch, date, hour), status });
  }
  return slots;
}
