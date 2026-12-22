// Provided tests: prices (booking-rules.md section 2). Prices are in paise.
// Do not change this file. Add your own tests in test/my-rules.test.js.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { slotAt, startServer } from './helpers/server.js';

const NOW = '2026-12-17T10:00:00+05:30';
let app;
before(async () => { app = await startServer(NOW); });
after(async () => { await app.close(); });

async function priceOf(pitch, date, start) {
  const res = await app.get(`/api/slots?pitch=${pitch}&date=${date}`);
  const slot = slotAt(res.body, start);
  assert.ok(slot, `expected a ${start} slot for ${pitch} on ${date}`);
  return slot.pricePaise;
}

test('weekday box cricket: off-peak before 17:00, peak from 17:00', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-17', '10:00'), 80000);
  assert.equal(await priceOf('VN-C1', '2026-12-17', '16:00'), 80000);
  assert.equal(await priceOf('VN-C1', '2026-12-17', '17:00'), 140000);
  assert.equal(await priceOf('VN-C1', '2026-12-17', '21:00'), 140000);
});

test('a Monday is not a weekend', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-21', '09:00'), 80000);
  assert.equal(await priceOf('RAU-F1', '2026-12-21', '19:00'), 160000);
});

test('Saturday adds Rs 200 to every slot', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-19', '18:00'), 160000);
  assert.equal(await priceOf('RAU-F1', '2026-12-19', '18:00'), 180000);
});

test('the late 23:00 slot on a Saturday costs Rs 1,200', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-19', '23:00'), 120000);
});

test('a special date on a weekday adds Rs 200', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-25', '18:00'), 160000);
});

test('a special date that is also a weekend adds Rs 200 only once', async () => {
  assert.equal(await priceOf('VN-C1', '2026-12-27', '18:00'), 160000);
  assert.equal(await priceOf('PL-F1', '2026-12-27', '08:00'), 120000);
});
