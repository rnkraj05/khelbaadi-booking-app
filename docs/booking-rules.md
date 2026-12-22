# Khelbaadi Turfs (fictional): online booking rules, version 1.2

Owner sign-off: 20 November 2026. These rules are the specification for the booking API.
When the code and this document disagree, this document is right.

All money is in **paise** (100 paise = Rs 1). All times are **India Standard Time (IST, UTC+05:30)**.

---

## 1. Venues, pitches and slots

| Venue | Pitch id | Sport | Opening hours |
| --- | --- | --- | --- |
| Khelbaadi Vijay Nagar (`VN`) | `VN-C1`, `VN-C2` | box cricket | 06:00 to 23:00. **Fridays and Saturdays until 24:00.** |
| Khelbaadi Rau (`RAU`) | `RAU-C1` (box cricket), `RAU-F1` (5-a-side football) | | 06:00 to 22:00 |
| Khelbaadi Palasia (`PL`) | `PL-F1` | 5-a-side football (rooftop) | 07:00 to 23:00. **Closed on Mondays.** |

The same data is in `data/venues.json` (`lateClose` holds the Friday/Saturday hours).

- A slot is **one hour** and starts on the hour. The last slot of the day ends at closing time.
  Example: Vijay Nagar on a Saturday has 18 slots, 06:00 to 24:00; the last one is 23:00-24:00.
- A **slot id** is `<pitch id>-<date YYYY-MM-DD>-<start hour HH>`.
  `VN-C1-2026-12-19-18` is Cricket box 1 at Vijay Nagar on 19 December 2026, 18:00-19:00.
- A slot **exists** only if its hour is inside the opening hours of that date. Anything else is
  `404 NO_SUCH_SLOT` (for example `RAU-C1-...-22`, `PL-F1` on a Monday, or a date such as `2026-02-30`).

## 2. Prices

| Sport | Off-peak (starts 06:00-16:00) | Peak (starts 17:00-22:00) | Late (starts 23:00) |
| --- | --- | --- | --- |
| `box_cricket` | 80000 | 140000 | 100000 |
| `football_5` | 100000 | 160000 | 100000 |

- **Surcharge:** add `surchargePaise` (20000) on Saturdays, Sundays and every date listed in
  `data/special-dates.json`. Add it **once**, even if a special date falls on a weekend.
- "Saturday" means Saturday **in India**, for the slot's date.
- The office edits `data/special-dates.json` a few times a year. Reading it once when the server
  starts is fine; they restart the server after editing it.

## 3. Holds

A customer first **holds** a free slot. The hold lasts **10 minutes** (`expiresAt` = time of the
request + 10 minutes). While it is held, nobody else can hold that slot.

The server checks, in this order, and stops at the first problem:

1. The body has a `slotId` (text), a `name` of 2-40 characters after trimming spaces, and a valid `phone` (section 4).
2. The slot exists (section 1).
3. **Notice:** the slot starts at least 60 minutes from now. Otherwise `422 TOO_SOON`. A slot that has already started is also `TOO_SOON`.
4. **How far ahead:** the slot's date is at most 14 days after today's date (both in IST). Today + 14 is allowed; today + 15 is `422 TOO_FAR`.
5. **Hold limit:** one phone number may have at most **2 active holds**. A third is `409 HOLD_LIMIT`.
6. **Free:** nobody else has an active hold or a booking on the slot. Otherwise `409 SLOT_TAKEN`.

A hold is **active** until it is confirmed, released, or its 10 minutes are over.
An **expired** hold (now >= `expiresAt`) blocks nothing: the slot is free again, it no longer
counts toward the hold limit, and it cannot be confirmed.

## 4. Phone numbers and names

People type mobile numbers in many ways. All of these are the same number and must be accepted:

`9826012345`, `98260 12345`, `98260-12345`, `+919826012345`, `+91 98260 12345`, `+91-9826012345`,
`919826012345`, `91 98260 12345`, `09826012345`, `098260 12345`, ` 9826012345 `

Rule: remove spaces and hyphens. Then remove a leading `+91`, or a leading `91` if 12 digits are
left, or a leading `0` if 11 digits are left. What remains must be 10 digits starting with 6, 7, 8
or 9. **Store those 10 digits**, so the hold limit sees one person however they typed the number.
Everything else is `400 INVALID_PHONE`.

## 5. Confirming a hold

- Within the 10 minutes (now < `expiresAt`): the hold becomes a **booking** with a reference like `KB-7QX2MD`. `200`.
- At or after `expiresAt`: `410 HOLD_EXPIRED`. The customer must hold the slot again.
- Confirming a hold that is **already confirmed** returns the **same** booking (`200`, same `bookingRef`).
  It must never create a second booking. Customers double-tap on slow mobile networks.
- Confirming a released hold: `409 HOLD_RELEASED`.

## 6. Releasing a hold

- `DELETE` on an active or expired hold releases it: `204`. Releasing twice is fine (`204` again).
- A confirmed hold cannot be released here: `409 ALREADY_CONFIRMED`. (Cancellations are handled at the desk.)

## 7. HTTP API

Every error has this shape: `{ "error": { "code": "SLOT_TAKEN", "message": "Text for people" } }`.

| Method and path | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/health` | | `200 {"ok":true}` | |
| `GET /api/venues` | | `200 {"venues":[...]}` with each venue's pitches | |
| `GET /api/slots?pitch=VN-C1&date=2026-12-19` | | `200 {"pitch","date","slots":[{"slotId","start":"18:00","end":"19:00","pricePaise","status"}]}` | `404 NO_SUCH_PITCH`, `400 INVALID_INPUT` (date not a real YYYY-MM-DD date) |
| `POST /api/holds` | `{"slotId","name","phone"}` | `201 {"holdId","slotId","amountPaise","expiresAt"}` | `400 INVALID_INPUT`, `400 INVALID_PHONE`, `404 NO_SUCH_SLOT`, `422 TOO_SOON`, `422 TOO_FAR`, `409 HOLD_LIMIT`, `409 SLOT_TAKEN` |
| `POST /api/holds/:id/confirm` | | `200 {"bookingRef","slotId","amountPaise"}` | `404 NO_SUCH_HOLD`, `409 HOLD_RELEASED`, `410 HOLD_EXPIRED` |
| `DELETE /api/holds/:id` | | `204` | `404 NO_SUCH_HOLD`, `409 ALREADY_CONFIRMED` |

- `expiresAt` is written in IST with its offset, for example `2026-12-17T10:10:00+05:30`.
- Slot `status` in the grid is one of: `booked` (confirmed), `held` (active hold), `free`
  (can be held now) or `closed` (exists, but cannot be held now because of the notice or the 14-day rule).
  `booked` beats `held`, and both beat `free`/`closed`.

## 8. Data integrity

- **The database itself must make a double booking impossible**, even when two requests arrive in the
  same millisecond or two copies of the server share one database file. A check in JavaScript
  ("is anyone holding this slot?") followed later by an insert is not enough on its own.
- The schema lives in `db/migrations/`. **Never edit a migration that has already run** on someone's
  database (`001_create_tables.sql` has). To change the schema, add a new numbered file such as
  `002_something.sql`.

## 9. Time

- All rules use IST. India has no daylight saving, so IST is always UTC+05:30.
- The server may run on a computer set to any time zone. Cloud servers usually use UTC; the soft
  launch ran on a test server in a US region. **Results must never depend on the computer's time
  zone.** The provided tests run in the `America/Los_Angeles` zone on purpose.
- Server code asks `clock.now()` for the time (never `Date.now()`), so tests can control it.
- `src/ist.js` has helpers that are already correct and tested.
