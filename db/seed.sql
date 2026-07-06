-- Kenya Red Cross national coverage
INSERT INTO responders (organization, contact_info, operational_bounds, active)
VALUES ('Kenya Red Cross (National)', '{"phone":"+254700000000"}',
        ST_GeomFromText('POLYGON((33.9 -4.7, 41.9 -4.7, 41.9 5.0, 33.9 5.0, 33.9 -4.7))', 4326),
        true);

-- Local gazetteer entries for common Kenyan locations
INSERT INTO local_gazetteer (name, geom, source, verified) VALUES
('Kanyakwar bridge', ST_SetSRID(ST_MakePoint(34.7680, -0.0917), 4326), 'manual', true),
('Mombasa',          ST_SetSRID(ST_MakePoint(39.6682, -4.0435), 4326), 'manual', true),
('Nairobi',          ST_SetSRID(ST_MakePoint(36.8219, -1.2921), 4326), 'manual', true),
('Eldoret',          ST_SetSRID(ST_MakePoint(35.2699,  0.5204), 4326), 'manual', true),
('Kisumu',           ST_SetSRID(ST_MakePoint(34.7680, -0.0917), 4326), 'manual', true),
('Nakuru',           ST_SetSRID(ST_MakePoint(36.0667, -0.2833), 4326), 'manual', true);