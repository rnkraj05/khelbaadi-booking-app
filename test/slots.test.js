// Provided tests: the slot grid (booking-rules.md sections 1, 3 and 7).
// Do not change this file. Add your own tests in test/my-rules.test.js.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { slotAt, startServer } from './helpers/server.js';

// Thursday 17 December 2026, 10:00 in India.
const NOW = '2026-12-17T10:00:00+05:30';
let app;
before(async () => { app = await startServer(NOW); });
after(async () => { await app.close(); });

test('GET /api/venues lists 3 venues and 5 pitches', async () => {
  const res = await app.get('/api/venues');
  assert.equal(res.status, 200);
  assert.equal(res.body.venues.length, 3);
  assert.equal(res.body.venues.flatMap((v) => v.pitches).length, 5);
});

test('VN-C1 on a Thursday has 17 one-hour slots from 06:00 to 22:00', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(res.status, 200);
  assert.equal(res.body.slots.length, 17);
  assert.equal(res.body.slots[0].start, '06:00');
  assert.equal(res.body.slots.at(-1).start, '22:00');
  assert.equal(res.body.slots.at(-1).end, '23:00');
});

test('VN-C1 on a Saturday also has the late 23:00 slot', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-12-19');
  assert.equal(res.body.slots.length, 18);
  assert.equal(res.body.slots.at(-1).start, '23:00');
  assert.equal(res.body.slots.at(-1).end, '24:00');
});

test('Rau closes at 22:00, so its last slot starts at 21:00', async () => {
  const res = await app.get('/api/slots?pitch=RAU-C1&date=2026-12-18');
  assert.equal(res.body.slots.length, 16);
  assert.equal(res.body.slots.at(-1).start, '21:00');
});

test('Palasia is closed on Mondays: no slots', async () => {
  const res = await app.get('/api/slots?pitch=PL-F1&date=2026-12-21');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.slots, []);
});

test('an unknown pitch gives 404 NO_SUCH_PITCH', async () => {
  const res = await app.get('/api/slots?pitch=VN-C9&date=2026-12-17');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NO_SUCH_PITCH');
});

test('a date in the wrong format gives 400 INVALID_INPUT', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=17-12-2026');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'INVALID_INPUT');
});

test('a date that does not exist gives 400 INVALID_INPUT', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-02-30');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'INVALID_INPUT');
});

test('slots that start in less than 60 minutes show as closed', async () => {
  app.setNow('2026-12-17T17:30:00+05:30');
  const res = await app.get('/api/slots?pitch=VN-C2&date=2026-12-17');
  assert.equal(slotAt(res.body, '17:00').status, 'closed');
  assert.equal(slotAt(res.body, '18:00').status, 'closed');
  assert.equal(slotAt(res.body, '19:00').status, 'free');
  app.setNow(NOW);
});

test('dates more than 14 days ahead show every slot as closed', async () => {
  const far = await app.get('/api/slots?pitch=VN-C2&date=2027-01-01');
  assert.ok(far.body.slots.length > 0);
  assert.ok(far.body.slots.every((s) => s.status === 'closed'));
  const edge = await app.get('/api/slots?pitch=VN-C2&date=2026-12-31');
  assert.equal(slotAt(edge.body, '18:00').status, 'free');
});
