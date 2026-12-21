-- Re-applies 0029 (its first run failed on D1 but was recorded). Every insert is guarded, so this is safe whatever 0029 saved.
-- Readings of 2026-12-21 supplied by the administrator. Tank level estimated at 49.8 cm (not measured).
INSERT INTO tank_measurements(id,measured_on,centimeters,created_by,created_at)
 SELECT 'tank-2026-12-21','2026-12-21',49.8,id,datetime('now') FROM users WHERE role='admin'
 AND NOT EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21') ORDER BY created_at LIMIT 1;
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-A1',a.id,'2026-12-21',2139.94,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='A1' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-A2',a.id,'2026-12-21',643.08,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='A2' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-A3',a.id,'2026-12-21',2227.36,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='A3' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-B1',a.id,'2026-12-21',1686.34,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='B1' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-B2',a.id,'2026-12-21',2999.05,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='B2' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-B3',a.id,'2026-12-21',3892.42,(SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1),datetime('now')
 FROM apartments a WHERE a.code='B3' AND EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO audit_events(id,actor_id,action,entity_type,entity_id,details,created_at)
 SELECT lower(hex(randomblob(16))),NULL,'heating_reading_created','heating_reading','2026-12-21','{"tank_cm":49.8,"tank_estimated":true,"source":"administrator 2026-12-21"}',datetime('now')
 WHERE NOT EXISTS(SELECT 1 FROM audit_events WHERE action='heating_reading_created' AND entity_id='2026-12-21');
