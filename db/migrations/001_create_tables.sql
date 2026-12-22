-- Khelbaadi slot booking: first version of the schema.
-- Times are stored as milliseconds since 1970 (UTC instants). Money is stored in paise.

CREATE TABLE holds (
  id            TEXT PRIMARY KEY,
  slot_id       TEXT NOT NULL,            -- e.g. VN-C1-2026-12-19-18
  pitch_id      TEXT NOT NULL,
  phone         TEXT NOT NULL,
  name          TEXT NOT NULL,
  amount_paise  INTEGER NOT NULL CHECK (amount_paise > 0),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'confirmed', 'released')),
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL
);

CREATE INDEX holds_by_slot ON holds (slot_id);
CREATE INDEX holds_by_phone ON holds (phone);

CREATE TABLE bookings (
  ref           TEXT PRIMARY KEY,         -- e.g. KB-7QX2MD
  hold_id       TEXT NOT NULL REFERENCES holds (id),
  slot_id       TEXT NOT NULL,
  phone         TEXT NOT NULL,
  amount_paise  INTEGER NOT NULL CHECK (amount_paise > 0),
  created_at    INTEGER NOT NULL
);
