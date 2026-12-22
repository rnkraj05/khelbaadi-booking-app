// Replays a recorded day of booking traffic against your server and prints a summary.
//
//   npm run replay -- data/replay-2026-11-28.jsonl
//
// The server runs inside this process with an empty in-memory database. Before
// each request the fake clock is set to the time the request was recorded, so
// holds expire exactly as they did on the day. Lines that share a "burst" id
// were sent at the same moment and are sent in parallel here too.
//
// If the file has "expect" fields (the self-check day does), every response is
// compared with the expected one and the first differences are printed.
// You do not need to change this file.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

process.env.TZ = 'America/Los_Angeles'; // same reason as in the tests
const { createApp } = await import('../src/app.js');
const { clock } = await import('../src/clock.js');

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run replay -- data/replay-YYYY-MM-DD.jsonl');
  process.exit(2);
}
const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const day = (path.basename(file).match(/\d{4}-\d{2}-\d{2}/) || ['unknown'])[0];

const app = createApp({ dbPath: ':memory:' });
await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${app.server.address().port}`;

const holdIds = new Map();    // alias from the file -> holdId from your server
const burstWinner = new Map();
const bookings = new Map();   // bookingRef -> amountPaise
const results = [];           // { line, status, code, digest }

async function send(line) {
  let method;
  let url;
  let body;
  if (line.op === 'hold') {
    method = 'POST'; url = '/api/holds'; body = line.body;
  } else if (line.op === 'confirm' || line.op === 'release') {
    const id = line.hold.startsWith('burst:') ? burstWinner.get(line.hold.slice(6)) : holdIds.get(line.hold);
    if (!id) return { line, status: 'SKIPPED', code: 'UNKNOWN_HOLD' };
    method = line.op === 'confirm' ? 'POST' : 'DELETE';
    url = line.op === 'confirm' ? `/api/holds/${id}/confirm` : `/api/holds/${id}`;
  } else if (line.op === 'grid') {
    method = 'GET'; url = `/api/slots?pitch=${line.pitch}&date=${line.date}`;
  } else {
    throw new Error(`Unknown op on line ${line.seq}`);
  }
  let res;
  let json = null;
  try {
    res = await fetch(base + url, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    json = text ? JSON.parse(text) : null;
  } catch (err) {
    return { line, status: 'ERROR', code: err.code || 'FETCH_FAILED' };
  }
  const out = { line, status: res.status, code: res.status >= 400 ? json?.error?.code ?? '?' : '' };
  if (line.op === 'hold' && res.status === 201) {
    if (line.saveAs) holdIds.set(line.saveAs, json.holdId);
    if (line.burst) burstWinner.set(line.burst, json.holdId);
  }
  if (line.op === 'confirm' && res.status === 200 && json?.bookingRef) {
    bookings.set(json.bookingRef, json.amountPaise);
  }
  if (line.op === 'grid' && res.status === 200) {
    const rows = (json.slots || []).map((s) => `${s.slotId}:${s.status}:${s.pricePaise}`).sort();
    out.digest = createHash('sha1').update(rows.join('|')).digest('hex').slice(0, 8);
  }
  return out;
}

for (let i = 0; i < lines.length;) {
  const group = [lines[i]];
  if (lines[i].burst) {
    while (i + group.length < lines.length && lines[i + group.length].burst === lines[i].burst
      && lines[i + group.length].op === 'hold') {
      group.push(lines[i + group.length]);
    }
  }
  clock.setFake(Date.parse(group[0].at));
  const done = await Promise.all(group.map(send));
  results.push(...done);
  i += group.length;
}

app.server.closeAllConnections();
app.server.close();

// ---- summary (same format as the reviewer's key)
const OP_ORDER = { hold: 0, confirm: 1, release: 2, grid: 3 };
const counts = new Map();
for (const r of results) {
  const key = JSON.stringify([OP_ORDER[r.line.op], r.line.op, r.status, r.code]);
  counts.set(key, (counts.get(key) || 0) + 1);
}
const keys = [...counts.keys()].map((k) => JSON.parse(k)).sort((a, b) => (
  a[0] - b[0]
  || (typeof a[2] === typeof b[2] ? (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0) : (typeof a[2] === 'number' ? -1 : 1))
  || (a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0)
));
const rupees = (paise) => `₹${new Intl.NumberFormat('en-IN').format(Math.floor(paise / 100))}`
  + (paise % 100 ? `.${String(paise % 100).padStart(2, '0')}` : '');
const total = [...bookings.values()].reduce((a, b) => a + b, 0);
const out = [`Khelbaadi replay ${day}`, `requests ${results.length}`];
for (const k of keys) out.push(`${k[1]} ${k[2]}${k[3] ? ` ${k[3]}` : ''} ${counts.get(JSON.stringify(k))}`);
out.push(`grid digest ${createHash('sha1').update(results.filter((r) => r.line.op === 'grid').map((r) => r.digest ?? '--------').join('')).digest('hex').slice(0, 8)}`);
out.push(`bookings ${bookings.size}`);
out.push(`booked value ${rupees(total)}`);
const text = out.join('\n');
const fingerprint = createHash('sha1').update(text).digest('hex').slice(0, 10);
console.log(text);
console.log(`fingerprint ${fingerprint}`);

mkdirSync('replay-output', { recursive: true });
writeFileSync(path.join('replay-output', `${day}-summary.txt`), `${text}\nfingerprint ${fingerprint}\n`);

// ---- compare with expectations, if the file has them
if (lines.some((l) => l.expect)) {
  const problems = [];
  const sig = (e) => `${e.status}${e.code ? ` ${e.code}` : ''}`;
  for (let i = 0; i < results.length;) {
    const r = results[i];
    if (r.line.burst && r.line.op === 'hold') {
      const group = [];
      while (i < results.length && results[i].line.burst === r.line.burst && results[i].line.op === 'hold') group.push(results[i++]);
      const want = group.map((g) => sig(g.line.expect)).sort().join(', ');
      const got = group.map((g) => sig(g)).sort().join(', ');
      if (want !== got) problems.push(`lines ${group[0].line.seq}-${group.at(-1).line.seq} (burst ${r.line.burst}, ${r.line.body.slotId}): expected [${want}] got [${got}]`);
      continue;
    }
    const e = r.line.expect;
    const what = r.line.op === 'hold' ? `hold ${r.line.body.slotId} phone "${r.line.body.phone}"`
      : r.line.op === 'grid' ? `grid ${r.line.pitch} ${r.line.date}` : `${r.line.op} ${r.line.hold}`;
    if (sig(e) !== sig(r)) problems.push(`line ${r.line.seq} at ${r.line.at}: ${what}: expected ${sig(e)} got ${sig(r)}`);
    else if (e.digest && e.digest !== r.digest) problems.push(`line ${r.line.seq} at ${r.line.at}: ${what}: slot statuses or prices differ`);
    i++;
  }
  if (problems.length) {
    console.log(`\n${problems.length} response(s) differ from what was expected. First ${Math.min(15, problems.length)}:`);
    for (const p of problems.slice(0, 15)) console.log(`  ${p}`);
    process.exitCode = 1;
  } else {
    console.log('\nEvery response matches what was expected.');
  }
}
