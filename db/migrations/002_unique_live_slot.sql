-- A slot can have only one active hold or confirmed booking at a time.
-- Expired/released holds are excluded; their history remains in the table.
CREATE UNIQUE INDEX one_live_claim_per_slot
ON holds (slot_id)
WHERE status IN ('active', 'confirmed');
