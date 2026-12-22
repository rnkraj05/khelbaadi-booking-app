// Provided tests: money and time shown on the booking page (public/format.js).
// Do not change this file. Add your own tests in test/my-rules.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatHour, formatRupees } from '../public/format.js';

test('paise are shown as rupees', () => {
  assert.equal(formatRupees(140000), '₹1,400');
  assert.equal(formatRupees(80000), '₹800');
  assert.equal(formatRupees(0), '₹0');
});

test('large amounts use Indian grouping (lakh and crore)', () => {
  assert.equal(formatRupees(15760000), '₹1,57,600');
  assert.equal(formatRupees(1234567800), '₹1,23,45,678');
});

test('paise are shown only when they are not zero', () => {
  assert.equal(formatRupees(80050), '₹800.50');
  assert.equal(formatRupees(80005), '₹800.05');
});

test('hours are shown the way people say them', () => {
  assert.equal(formatHour('06:00'), '6 am');
  assert.equal(formatHour('12:00'), '12 noon');
  assert.equal(formatHour('18:00'), '6 pm');
  assert.equal(formatHour('24:00'), 'midnight');
});
