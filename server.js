// Starts the Khelbaadi booking server on http://localhost:3000 (or $PORT).
//   npm start                 real time
//   npm run demo              time starts at Friday 18 Dec 2026, 16:30 in India
//   node server.js --now=2026-12-19T09:00:00+05:30
//   npm run demo -- --tz=Asia/Tokyo   pretend the computer is set to another time zone
import { createApp } from './src/app.js';
import { clock } from './src/clock.js';

const tzArg = process.argv.find((a) => a.startsWith('--tz='));
if (tzArg) process.env.TZ = tzArg.slice('--tz='.length);

const nowArg = process.argv.find((a) => a.startsWith('--now='));
if (nowArg) {
  const ms = Date.parse(nowArg.slice('--now='.length));
  if (!Number.isFinite(ms)) {
    console.error('Could not read --now. Use a form like --now=2026-12-18T16:30:00+05:30');
    process.exit(2);
  }
  clock.startAt(ms);
}

const port = Number(process.env.PORT) || 3000;
const { server } = createApp({ dbPath: process.env.KB_DB || 'khelbaadi.db' });

server.listen(port, '127.0.0.1', () => {
  console.log(`Khelbaadi booking is running on http://localhost:${port}`);
  if (nowArg) console.log(`Demo clock started at ${nowArg.slice('--now='.length)}`);
  if (tzArg) console.log(`This computer now pretends to be in the ${process.env.TZ} time zone`);
});
