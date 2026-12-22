// The HTTP API. The contract (paths, bodies, status codes) is in docs/booking-rules.md section 7.
import { clock } from './clock.js';
import { ApiError, readJson, sendJson } from './http.js';
import { confirmHold, createHold, releaseHold } from './holds.js';
import { gridFor } from './slots.js';
import { isValidDate } from './ist.js';
import { getPitch, venues } from './venues.js';

export function registerRoutes(router) {
  router.get('/api/health', ({ res }) => sendJson(res, 200, { ok: true }));

  router.get('/api/venues', ({ res }) => {
    sendJson(res, 200, {
      venues: venues.map((v) => ({
        id: v.id,
        name: v.name,
        area: v.area,
        opens: v.opens,
        closes: v.closes,
        lateClose: v.lateClose,
        closedDays: v.closedDays,
        pitches: v.pitches,
      })),
    });
  });

  router.get('/api/slots', async ({ res, url, db }) => {
    const pitch = getPitch(url.searchParams.get('pitch'));
    if (!pitch) throw new ApiError(404, 'NO_SUCH_PITCH', 'There is no pitch with that id.');
    const date = url.searchParams.get('date') ?? '';
    if (!isValidDate(date)) throw new ApiError(400, 'INVALID_INPUT', 'date must be a real date written as YYYY-MM-DD.');
    const slots = await gridFor(db, pitch, date, clock.now());
    sendJson(res, 200, { pitch: pitch.id, date, slots });
  });

  router.post('/api/holds', async ({ req, res, db }) => {
    const body = await readJson(req);
    const hold = await createHold(db, body, clock.now());
    sendJson(res, 201, hold);
  });

  router.post('/api/holds/:id/confirm', async ({ res, params, db }) => {
    const booking = await confirmHold(db, params.id, clock.now());
    sendJson(res, 200, booking);
  });

  router.delete('/api/holds/:id', async ({ res, params, db }) => {
    await releaseHold(db, params.id, clock.now());
    sendJson(res, 204);
  });
}
