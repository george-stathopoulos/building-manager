-- Owner (B3) fuel position, confirmed by the administrator on 2026-12-20.
-- Tank on 2026-04-22: 30 cm x 20 L = 600 L at 1.02717 EUR/L = 616.30 EUR.
-- Less tenant credits A3 59.67 and B1 75.68 = 480.95 EUR, the fuel belonging to the owner.
-- Tenants had paid the owner for all consumption up to that date. Their records are not changed.
UPDATE fuel_openings SET deposited_cents=48095,estimated_consumed_cents=0,
 note='Καύσιμο ιδιοκτήτη στη δεξαμενή 22/04/2026: 600 L × 1,027 €/L = 616,30 € − πιστώσεις Α3 59,67 € και Β1 75,68 €. Επιβεβαίωση διαχειριστή 20/12/2026.'
 WHERE apartment_id=(SELECT id FROM apartments WHERE code='B3') AND as_of='2026-04-22' AND deposited_cents=0 AND estimated_consumed_cents=0;
-- The owner paid the part of the 2026-12-03 delivery not covered by tenant deposits: 1,250 - 750 = 500 EUR.
INSERT INTO payments(id,apartment_id,kind,amount_cents,paid_on,created_by,created_at)
 SELECT 'owner-fuel-2026-12-03',a.id,'heating',50000,'2026-12-03',u.id,datetime('now')
 FROM apartments a CROSS JOIN (SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1) u
 WHERE a.code='B3' AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.apartment_id=a.id AND p.kind='heating' AND p.paid_on>'2026-04-22');
INSERT INTO audit_events(id,actor_id,action,entity_type,entity_id,details,created_at)
 VALUES(lower(hex(randomblob(16))),NULL,'owner_fuel_credit_recorded','fuel_settlement','2026-04-22','{"B3_opening_cents":48095,"B3_payment_cents":50000,"paid_on":"2026-12-03","source":"administrator confirmation 2026-12-20"}',datetime('now'));
