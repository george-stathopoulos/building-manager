-- Administrator correction 2026-12-21: the 2026-04-22 dipstick reading was 31 cm, not 30.
-- 30 cm made the tank appear to rise 1 cm by 2026-12-03 with no delivery, leaving 20 L unassigned.
UPDATE tank_measurements SET centimeters=31 WHERE measured_on='2026-04-22' AND centimeters=30;
-- The extra 20 L belonged to the owner: 620 L x 1.027174 EUR/L = 636.85 - tenant credits 135.35 = 501.50 EUR.
UPDATE fuel_openings SET deposited_cents=50150,
 note='Καύσιμο ιδιοκτήτη στη δεξαμενή 22/04/2026: 620 L × 1,027 €/L = 636,85 € − πιστώσεις Α3 59,67 € και Β1 75,68 €. Διόρθωση στάθμης 30→31 εκ. στις 21/12/2026.'
 WHERE apartment_id=(SELECT id FROM apartments WHERE code='B3') AND as_of='2026-04-22' AND deposited_cents=48095;
INSERT INTO audit_events(id,actor_id,action,entity_type,entity_id,details,created_at)
 VALUES(lower(hex(randomblob(16))),NULL,'tank_reading_corrected','tank_measurement','2026-04-22','{"before_cm":30,"after_cm":31,"B3_opening_before":48095,"B3_opening_after":50150,"source":"administrator instruction 2026-12-21"}',datetime('now'));
