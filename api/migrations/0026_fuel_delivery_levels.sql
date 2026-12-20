-- Measured tank level immediately before and after each delivery (cm). Optional for existing rows.
-- The level before is used by the consumption model, so a refill is never counted twice.
ALTER TABLE fuel_deliveries ADD COLUMN before_cm REAL;
ALTER TABLE fuel_deliveries ADD COLUMN after_cm REAL;
-- Administrator-confirmed levels for the 2026-12-03 delivery (31 cm before, 81 cm after).
-- Meter readings, tank readings, costs and deposits are not changed.
UPDATE fuel_deliveries SET before_cm=31,after_cm=81 WHERE delivered_on='2026-12-03' AND liters=1000 AND cost_cents=125000;
INSERT INTO audit_events(id,actor_id,action,entity_type,entity_id,details,created_at)
 SELECT lower(hex(randomblob(16))),NULL,'fuel_delivery_levels_recorded','fuel_delivery',id,'{"before_cm":31,"after_cm":81,"source":"administrator instruction 2026-12-20"}',datetime('now')
 FROM fuel_deliveries WHERE delivered_on='2026-12-03' AND before_cm=31 AND after_cm=81;
