# Bug log

| # | Complaint(s) | Symptom (what people saw) | Root cause (file, function, why it was wrong) | Fix | Test that proves it |
| --- | --- | --- | --- | --- | --- |
| 1 | C1 | Two customers could receive a hold for the same pitch and hour. | `src/holds.js`, `createHold`: availability was checked and the insert happened after an `await`, so concurrent requests could both pass the check. The schema had no unique live-slot constraint. | Added `002_unique_live_slot.sql` with a partial unique index for active/confirmed slot claims. Moved the availability check and insert into one synchronous `BEGIN IMMEDIATE` transaction; mapped a uniqueness conflict to `409 SLOT_TAKEN`. | `test/holds.test.js`: “twenty people press Hold on the same slot at the same moment: exactly one wins” |
| 2 | C2 | Vijay Nagar Saturday 11 pm slot was missing. | `src/slots.js`, `openHours`: it always used the normal closing time and ignored `venue.lateClose`. | Select the late closing time for the configured Friday/Saturday days using the IST weekday. | `test/slots.test.js`: “VN-C1 on a Saturday also has the late 23:00 slot”; `test/my-rules.test.js`: “Vijay Nagar has a 23:00 slot on Friday but not Thursday” |
| 3 | C3, C4 | Peak slots had off-peak prices; Monday looked like weekend; special dates missed surcharge. | `src/pricing.js`, `priceFor`: peak comparison excluded 17:00, weekday was calculated in the host timezone, and special-date entries were objects rather than strings. | Corrected peak range to 17:00–22:00, used `weekdayOf(date)` (IST), checked `entry.date`, and loaded special dates once at startup. | `test/pricing.test.js`: peak, Monday, Saturday, special-date tests |
| 4 | C4, C10 | Slot start and calendar-day decisions changed with the US server timezone. | `src/slots.js`, `slotStartMs`: parsing a timezone-less date-time used the computer's local timezone. | Build slot instants with the supplied `istMs` helper; date/day decisions use IST helpers. | `test/holds.test.js`: “a slot that has already started cannot be held”; `test/slots.test.js`: “slots that start in less than 60 minutes show as closed”; Tokyo demo check |
| 5 | C5 | Valid Indian mobile numbers with +91, 91 or a leading 0 were rejected. | `src/phone.js`, `normalisePhone`: it removed spaces only and accepted only the bare 10-digit form. | Remove spaces and hyphens, strip the permitted country/leading-zero prefixes, then validate and store the canonical 10 digits. | `test/holds.test.js`: phone normalisation and hold-limit test; `test/my-rules.test.js`: “12-digit phone beginning with 91 is normalised and accepted” |
| 6 | C6, C7 | Expired holds continued blocking slots and counted toward the phone limit. | `src/holds.js`, `createHold`, and `src/slots.js`, `gridFor`: active status was treated as live without checking `expires_at`. | Expire old active rows inside the hold transaction before counting/checking; grid queries include only active holds whose expiry is in the future. | `test/holds.test.js`: “when a hold expires, the slot is free again”; `test/my-rules.test.js`: “expired holds no longer count toward the two-hold phone limit” |
| 7 | C8 | A hold could be confirmed after expiry, or confirming twice created another booking reference. | `src/holds.js`, `confirmHold`: it did not check expiry and always generated a new booking reference and booking row. | Return `410 HOLD_EXPIRED` at/after expiry; if already confirmed, read and return the existing booking. Confirmation is transactional. | `test/holds.test.js`: “confirming at or after expiry gives 410 HOLD_EXPIRED” and “confirming twice returns the same booking (safe to retry)” |
| 8 | C9 | The page displayed paise as whole rupees (e.g. ₹160,000 instead of ₹1,600). | `public/format.js`, `formatRupees`: it formatted the raw paise integer without dividing by 100 and used non-Indian grouping. | Convert paise to rupees, show non-zero paise as decimals, and use Indian digit grouping. | `test/format.test.js`: all three rupee-format tests |

## The migration I added

`db/migrations/002_unique_live_slot.sql` creates the partial unique index `one_live_claim_per_slot` on `holds(slot_id)` for rows whose status is `active` or `confirmed`. This is enforced by SQLite itself, so two server processes cannot both claim one slot even if they race. Expired and released hold history remains stored but does not block a new claim. `001_create_tables.sql` is unchanged.

## Replay results

- Self-check day 2026-11-28: `fingerprint 43ce276db1`; the replay ends with `Every response matches what was expected.`
- Proof day 2026-12-05: `fingerprint c81cc53bd3`.

## One thing I learned

A check in application code is not enough to protect shared data from concurrent requests. The database needs a constraint as the final authority, and the check plus claim should run in one transaction. I also learned to represent business time explicitly instead of relying on the server's local timezone.
