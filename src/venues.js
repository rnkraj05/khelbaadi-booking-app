// Venue and pitch data from data/venues.json.
import { readFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync(new URL('../data/venues.json', import.meta.url), 'utf8'));

export const venues = raw.venues;

const pitchIndex = new Map();
for (const venue of venues) {
  for (const pitch of venue.pitches) {
    pitchIndex.set(pitch.id, { ...pitch, venue });
  }
}

/** The pitch with this id (with its venue attached), or null. */
export function getPitch(id) {
  return pitchIndex.get(id) ?? null;
}
