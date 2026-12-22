// Provided tests: holds and bookings (booking-rules.md sections 3 to 7).
// Do not change this file. Add your own tests in test/my-rules.test.js.
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { slotAt, startServer } from './helpers/server.js';

// Thursday 17 December 2026, 10:00 in India.
const NOW = '2026-12-17T10:00:00+05:30';
const EVENING = 'VN-C1-2026-12-17-18';
let app;
beforeEach(async () => { app = await startServer(NOW); });
afterEach(async () => { await app.close(); });

const hold = (slotId, phone = '9000012345', name = 'Arjun') => app.post('/api/holds', { slotId, phone, name });

test('a hold returns its id, the price and an expiry 10 minutes later', async () => {
  const res = await hold(EVENING);
  assert.equal(res.status, 201);
  assert.equal(typeof res.body.holdId, 'string');
  assert.equal(res.body.slotId, EVENING);
  assert.equal(res.body.amountPaise, 140000);
  assert.equal(Date.parse(res.body.expiresAt), Date.parse('2026-12-17T10:10:00+05:30'));
});

test('expiresAt is written in India time, e.g. 2026-12-17T10:10:00+05:30', async () => {
  const res = await hold(EVENING);
  assert.equal(res.body.expiresAt, '2026-12-17T10:10:00+05:30');
});

test('a slot that is held cannot be held by someone else', async () => {
  await hold(EVENING, '9000012345');
  const res = await hold(EVENING, '8000054321', 'Neha');
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'SLOT_TAKEN');
});

test('the grid shows held and booked slots', async () => {
  const h = await hold(EVENING);
  let grid = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(grid.body, '18:00').status, 'held');
  await app.post(`/api/holds/${h.body.holdId}/confirm`);
  grid = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(grid.body, '18:00').status, 'booked');
});

test('when a hold expires, the slot is free again', async () => {
  await hold(EVENING, '9000012345');
  app.setNow('2026-12-17T10:10:00+05:30');
  const grid = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(grid.body, '18:00').status, 'free');
  const res = await hold(EVENING, '8000054321', 'Neha');
  assert.equal(res.status, 201);
});

test('confirming within 10 minutes creates a booking', async () => {
  const h = await hold(EVENING);
  app.setNow('2026-12-17T10:09:59+05:30');
  const res = await app.post(`/api/holds/${h.body.holdId}/confirm`);
  assert.equal(res.status, 200);
  assert.match(res.body.bookingRef, /^KB-[A-Z0-9]{6}$/);
  assert.equal(res.body.amountPaise, 140000);
});

test('confirming at or after expiry gives 410 HOLD_EXPIRED', async () => {
  const h = await hold(EVENING);
  app.setNow('2026-12-17T10:10:00+05:30');
  const res = await app.post(`/api/holds/${h.body.holdId}/confirm`);
  assert.equal(res.status, 410);
  assert.equal(res.body.error.code, 'HOLD_EXPIRED');
});

test('confirming twice returns the same booking (safe to retry)', async () => {
  const h = await hold(EVENING);
  const first = await app.post(`/api/holds/${h.body.holdId}/confirm`);
  const second = await app.post(`/api/holds/${h.body.holdId}/confirm`);
  assert.equal(second.status, 200);
  assert.equal(second.body.bookingRef, first.body.bookingRef);
  const count = app.db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
  assert.equal(count, 1);
});

test('a released hold cannot be confirmed', async () => {
  const h = await hold(EVENING);
  assert.equal((await app.del(`/api/holds/${h.body.holdId}`)).status, 204);
  const res = await app.post(`/api/holds/${h.body.holdId}/confirm`);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'HOLD_RELEASED');
});

test('a confirmed booking cannot be released through DELETE', async () => {
  const h = await hold(EVENING);
  await app.post(`/api/holds/${h.body.holdId}/confirm`);
  const res = await app.del(`/api/holds/${h.body.holdId}`);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'ALREADY_CONFIRMED');
  const grid = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(grid.body, '18:00').status, 'booked');
});

test('one phone number may hold at most 2 slots at a time, however it is written', async () => {
  assert.equal((await hold('VN-C1-2026-12-17-18', '+91 90000 12345')).status, 201);
  assert.equal((await hold('VN-C1-2026-12-17-19', '090000-12345')).status, 201);
  const third = await hold('VN-C1-2026-12-17-20', '9000012345');
  assert.equal(third.status, 409);
  assert.equal(third.body.error.code, 'HOLD_LIMIT');
});

test('invalid phone numbers are refused with 400 INVALID_PHONE', async () => {
  for (const phone of ['12345', '5000012345', '+1 415 555 0100', '', '90000.12345']) {
    const res = await hold(EVENING, phone);
    assert.equal(res.status, 400, `phone "${phone}" should be refused`);
    assert.equal(res.body.error.code, 'INVALID_PHONE');
  }
});

test('a name must be 2 to 40 characters', async () => {
  const res = await hold(EVENING, '9000012345', ' A ');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'INVALID_INPUT');
});

test('a slot that starts in less than 60 minutes cannot be held', async () => {
  app.setNow('2026-12-17T17:30:00+05:30');
  const res = await hold(EVENING);
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'TOO_SOON');
});

test('a slot that has already started cannot be held', async () => {
  const res = await hold('VN-C1-2026-12-17-09');
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'TOO_SOON');
});

test('a slot more than 14 days ahead cannot be held; 14 days ahead is fine', async () => {
  const far = await hold('VN-C1-2027-01-01-18');
  assert.equal(far.status, 422);
  assert.equal(far.body.error.code, 'TOO_FAR');
  const edge = await hold('VN-C1-2026-12-31-18');
  assert.equal(edge.status, 201);
});

test('slots outside opening hours or on a closed day do not exist', async () => {
  for (const slotId of ['RAU-C1-2026-12-17-22', 'PL-F1-2026-12-21-18', 'VN-C2-2026-12-17-23', 'VN-C1-2026-02-30-18']) {
    const res = await hold(slotId);
    assert.equal(res.status, 404, `${slotId} should not exist`);
    assert.equal(res.body.error.code, 'NO_SUCH_SLOT');
  }
});

test('twenty people press Hold on the same slot at the same moment: exactly one wins', async () => {
  const attempts = Array.from({ length: 20 }, (_, i) => hold(EVENING, `90000${String(10000 + i)}`, `Player ${i}`));
  const results = await Promise.all(attempts);
  const won = results.filter((r) => r.status === 201);
  const lost = results.filter((r) => r.status === 409 && r.body.error.code === 'SLOT_TAKEN');
  assert.equal(won.length, 1);
  assert.equal(lost.length, 19);
});
