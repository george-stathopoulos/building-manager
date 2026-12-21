-- Readings of 2026-12-21 supplied by the administrator. Tank level estimated at 49.8 cm (not measured).
INSERT INTO tank_measurements(id,measured_on,centimeters,created_by,created_at)
 SELECT 'tank-2026-12-21','2026-12-21',49.8,id,datetime('now') FROM users WHERE role='admin'
 AND NOT EXISTS(SELECT 1 FROM tank_measurements WHERE measured_on='2026-12-21') ORDER BY created_at LIMIT 1;
INSERT INTO heating_readings(id,apartment_id,measured_on,reading,created_by,created_at)
 SELECT 'reading-2026-12-21-'||a.code,a.id,'2026-12-21',v.reading,u.id,datetime('now')
 FROM (SELECT 'A1' code,2139.94 reading UNION ALL SELECT 'A2',643.08 UNION ALL SELECT 'A3',2227.36
       UNION ALL SELECT 'B1',1686.34 UNION ALL SELECT 'B2',2999.05 UNION ALL SELECT 'B3',3892.42) v
 JOIN apartments a ON a.code=v.code
 CROSS JOIN (SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1) u
 WHERE EXISTS(SELECT 1 FROM tank_measurements WHERE id='tank-2026-12-21')
 AND NOT EXISTS(SELECT 1 FROM heating_readings h WHERE h.apartment_id=a.id AND h.measured_on='2026-12-21');
INSERT INTO audit_events(id,actor_id,action,entity_type,entity_id,details,created_at)
 SELECT lower(hex(randomblob(16))),NULL,'heating_reading_created','heating_reading','2026-12-21','{"tank_cm":49.8,"tank_estimated":true,"source":"administrator 2026-12-21"}',datetime('now')
 WHERE EXISTS(SELECT 1 FROM tank_measurements WHERE id='tank-2026-12-21');
