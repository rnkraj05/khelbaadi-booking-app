// Slot prices in paise. booking-rules.md section 2.
import { readFileSync } from 'node:fs';
import { weekdayOf } from './ist.js';

const BASE_PAISE = {
  box_cricket: { offPeak: 80000, peak: 140000, late: 100000 },
  football_5: { offPeak: 100000, peak: 160000, late: 100000 },
};
const special = JSON.parse(readFileSync(new URL('../data/special-dates.json', import.meta.url), 'utf8'));

/** Price in paise of the one-hour slot starting at `hour` (IST) on `date`. */
export async function priceFor(pitch, date, hour) {
  const table = BASE_PAISE[pitch.sport];
  let price = hour >= 17 && hour <= 22 ? table.peak : table.offPeak;
  if (hour === 23) price = table.late;
  const day = weekdayOf(date);
  if (day === 'Sat' || day === 'Sun' || special.dates.some((entry) => entry.date === date)) price += special.surchargePaise;
  return price;
}
