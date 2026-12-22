// Additional rules from docs/booking-rules.md that are not fully covered by
// the supplied test files.
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, slotAt } from './helpers/server.js';

let app;
beforeEach(async () => { app = await startServer('2026-12-17T10:00:00+05:30'); });
afterEach(async () => { await app.close(); });

const hold = (slotId, phone = '9826012345') => app.post('/api/holds', { slotId, name: 'Raunak', phone });

test('12-digit phone beginning with 91 is normalised and accepted', async () => {
  const res = await hold('VN-C1-2026-12-18-12', '91 98260 12345');
  assert.equal(res.status, 201);
});

test('a hold exactly 60 minutes before slot start is accepted', async () => {
  const res = await hold('VN-C1-2026-12-17-11');
  assert.equal(res.status, 201);
});

test('Vijay Nagar has a 23:00 slot on Friday but not Thursday', async () => {
  const friday = await app.get('/api/slots?pitch=VN-C1&date=2026-12-18');
  const thursday = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.ok(slotAt(friday.body, '23:00'));
  assert.equal(slotAt(thursday.body, '23:00'), undefined);
});

test('expired holds no longer count toward the two-hold phone limit', async () => {
  assert.equal((await hold('VN-C1-2026-12-18-12', '9123456789')).status, 201);
  assert.equal((await hold('VN-C1-2026-12-18-13', '9123456789')).status, 201);
  app.setNow('2026-12-17T10:10:00+05:30');
  assert.equal((await hold('VN-C1-2026-12-18-14', '9123456789')).status, 201);
});

test('releasing the same hold twice succeeds with 204 both times', async () => {
  const created = await hold('VN-C1-2026-12-18-15', '9234567890');
  assert.equal(created.status, 201);
  assert.equal((await app.del(`/api/holds/${created.body.holdId}`)).status, 204);
  assert.equal((await app.del(`/api/holds/${created.body.holdId}`)).status, 204);
});

test('a released hold makes its slot available to another phone', async () => {
  const first = await hold('VN-C1-2026-12-18-16', '9345678901');
  assert.equal(first.status, 201);
  await app.del(`/api/holds/${first.body.holdId}`);
  assert.equal((await hold('VN-C1-2026-12-18-16', '9876543210')).status, 201);
});
