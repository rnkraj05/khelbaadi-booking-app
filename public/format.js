// Small display helpers shared by the booking page (public/app.js) and the tests.
// All money in this project is an integer number of paise (100 paise = 1 rupee).

/**
 * Formats paise as Indian rupees for people to read.
 *   140000     -> '₹1,400'
 *   15760000   -> '₹1,57,600'   (Indian grouping: lakh, crore)
 *   80050      -> '₹800.50'     (paise shown only when they are not zero)
 */
export function formatRupees(paise) {
  const rupees = Math.floor(paise / 100);
  const fraction = paise % 100;
  return `₹${rupees.toLocaleString('en-IN')}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}

/** '18:00' -> '6 pm', '06:00' -> '6 am', '12:00' -> '12 noon', '24:00' -> 'midnight' */
export function formatHour(hhmm) {
  const h = Number(String(hhmm).slice(0, 2));
  if (h === 0 || h === 24) return 'midnight';
  if (h === 12) return '12 noon';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}
