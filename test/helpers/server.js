// Test helper: starts the app on a free port with an empty in-memory database
// and a fake clock.
//
// The tests deliberately run in the America/Los_Angeles time zone. Khelbaadi's
// server will run on a machine whose clock may be set to any zone (cloud
// servers usually use UTC). Your code must give the same answers everywhere,
// so it must never depend on the computer's own time zone.
process.env.TZ = 'America/Los_Angeles';

const { createApp } = await import('../../src/app.js');
const { clock } = await import('../../src/clock.js');

export async function startServer(nowIso) {
  if (nowIso) clock.setFake(Date.parse(nowIso));
  const app = createApp({ dbPath: ':memory:' });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;

  async function call(method, path, body) {
    const res = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  return {
    base,
    db: app.db,
    setNow: (iso) => clock.setFake(Date.parse(iso)),
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body ?? {}),
    del: (path) => call('DELETE', path),
    close: () => new Promise((resolve) => {
      app.server.closeAllConnections();
      app.server.close(() => resolve());
    }),
  };
}

/** Finds one slot in a GET /api/slots response by its start time, e.g. '18:00'. */
export function slotAt(gridBody, start) {
  return gridBody.slots.find((s) => s.start === start);
}
