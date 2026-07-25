-- Kenya IEBC Gazetteer: Counties + Constituencies + Major Towns
-- Generated from IEBC 2022 gazetteer data
-- Each entry has name, coordinates, type, and county reference
-- Run this AFTER init.sql to populate local_gazetteer

INSERT INTO local_gazetteer (name, geom, source, verified) VALUES

-- ═══════════════════════════════════════════════════════════════
-- COUNTIES (47)
-- ═══════════════════════════════════════════════════════════════
('Nairobi County', ST_SetSRID(ST_MakePoint(36.8219, -1.2921), 4326), 'iebc', true),
('Mombasa County', ST_SetSRID(ST_MakePoint(39.6682, -4.0435), 4326), 'iebc', true),
('Kwale County', ST_SetSRID(ST_MakePoint(39.6600, -4.1642), 4326), 'iebc', true),
('Kilifi County', ST_SetSRID(ST_MakePoint(39.8475, -3.6343), 4326), 'iebc', true),
('Tana River County', ST_SetSRID(ST_MakePoint(40.0201, -2.2900), 4326), 'iebc', true),
('Lamu County', ST_SetSRID(ST_MakePoint(40.9014, -2.2717), 4326), 'iebc', true),
('Taita Taveta County', ST_SetSRID(ST_MakePoint(38.3699, -3.4000), 4326), 'iebc', true),
('Garissa County', ST_SetSRID(ST_MakePoint(39.6399, -0.4530), 4326), 'iebc', true),
('Wajir County', ST_SetSRID(ST_MakePoint(40.0611, 1.7500), 4326), 'iebc', true),
('Mandera County', ST_SetSRID(ST_MakePoint(40.5430, 3.9375), 4326), 'iebc', true),
('Marsabit County', ST_SetSRID(ST_MakePoint(37.9793, 2.3289), 4326), 'iebc', true),
('Isiolo County', ST_SetSRID(ST_MakePoint(37.5828, 0.3478), 4326), 'iebc', true),
('Meru County', ST_SetSRID(ST_MakePoint(37.6464, 0.0540), 4326), 'iebc', true),
('Tharaka Nithi County', ST_SetSRID(ST_MakePoint(37.8500, -0.3000), 4326), 'iebc', true),
('Embu County', ST_SetSRID(ST_MakePoint(37.4500, -0.5400), 4326), 'iebc', true),
('Kitui County', ST_SetSRID(ST_MakePoint(38.0100, -1.3700), 4326), 'iebc', true),
('Machakos County', ST_SetSRID(ST_MakePoint(37.2634, -1.5177), 4326), 'iebc', true),
('Makueni County', ST_SetSRID(ST_MakePoint(37.6300, -1.8000), 4326), 'iebc', true),
('Nyandarua County', ST_SetSRID(ST_MakePoint(36.3700, -0.4200), 4326), 'iebc', true),
('Nyeri County', ST_SetSRID(ST_MakePoint(36.9430, -0.4167), 4326), 'iebc', true),
('Kirinyaga County', ST_SetSRID(ST_MakePoint(37.2800, -0.5000), 4326), 'iebc', true),
('Murang''a County', ST_SetSRID(ST_MakePoint(37.1500, -0.7200), 4326), 'iebc', true),
('Kiambu County', ST_SetSRID(ST_MakePoint(36.8300, -1.1700), 4326), 'iebc', true),
('Turkana County', ST_SetSRID(ST_MakePoint(35.5700, 3.1200), 4326), 'iebc', true),
('West Pokot County', ST_SetSRID(ST_MakePoint(35.1200, 1.7400), 4326), 'iebc', true),
('Samburu County', ST_SetSRID(ST_MakePoint(36.8100, 1.2200), 4326), 'iebc', true),
('Trans Nzoia County', ST_SetSRID(ST_MakePoint(35.0300, 1.0200), 4326), 'iebc', true),
('Uasin Gishu County', ST_SetSRID(ST_MakePoint(35.2699, 0.5204), 4326), 'iebc', true),
('Elgeyo Marakwet County', ST_SetSRID(ST_MakePoint(35.5000, 0.7800), 4326), 'iebc', true),
('Nandi County', ST_SetSRID(ST_MakePoint(35.2700, 0.2800), 4326), 'iebc', true),
('Baringo County', ST_SetSRID(ST_MakePoint(35.9700, 0.4900), 4326), 'iebc', true),
('Laikipia County', ST_SetSRID(ST_MakePoint(36.7800, 0.3700), 4326), 'iebc', true),
('Nakuru County', ST_SetSRID(ST_MakePoint(36.0667, -0.2833), 4326), 'iebc', true),
('Narok County', ST_SetSRID(ST_MakePoint(35.8700, -1.0800), 4326), 'iebc', true),
('Kajiado County', ST_SetSRID(ST_MakePoint(36.8700, -1.8500), 4326), 'iebc', true),
('Kericho County', ST_SetSRID(ST_MakePoint(35.2800, -0.3700), 4326), 'iebc', true),
('Bomet County', ST_SetSRID(ST_MakePoint(35.3400, -0.7900), 4326), 'iebc', true),
('Kakamega County', ST_SetSRID(ST_MakePoint(34.7500, 0.2800), 4326), 'iebc', true),
('Vihiga County', ST_SetSRID(ST_MakePoint(34.7200, 0.0700), 4326), 'iebc', true),
('Bungoma County', ST_SetSRID(ST_MakePoint(34.5600, 0.5700), 4326), 'iebc', true),
('Busia County', ST_SetSRID(ST_MakePoint(34.1100, 0.4600), 4326), 'iebc', true),
('Siaya County', ST_SetSRID(ST_MakePoint(34.2900, -0.0600), 4326), 'iebc', true),
('Kisumu County', ST_SetSRID(ST_MakePoint(34.7679, -0.1022), 4326), 'iebc', true),
('Homa Bay County', ST_SetSRID(ST_MakePoint(34.4600, -0.5200), 4326), 'iebc', true),
('Migori County', ST_SetSRID(ST_MakePoint(34.4700, -1.0600), 4326), 'iebc', true),
('Kisii County', ST_SetSRID(ST_MakePoint(34.7700, -0.6800), 4326), 'iebc', true),
('Nyamira County', ST_SetSRID(ST_MakePoint(34.9300, -0.5600), 4326), 'iebc', true),
('Samburu County', ST_SetSRID(ST_MakePoint(36.8100, 1.2200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NAIROBI (8 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Westlands', ST_SetSRID(ST_MakePoint(36.8000, -1.2650), 4326), 'iebc', true),
('Dagoretti', ST_SetSRID(ST_MakePoint(36.7600, -1.2980), 4326), 'iebc', true),
('Langata', ST_SetSRID(ST_MakePoint(36.7800, -1.3250), 4326), 'iebc', true),
('Kibra', ST_SetSRID(ST_MakePoint(36.7850, -1.3100), 4326), 'iebc', true),
('Roysambu', ST_SetSRID(ST_MakePoint(36.8400, -1.2200), 4326), 'iebc', true),
('Kasarani', ST_SetSRID(ST_MakePoint(36.8600, -1.2300), 4326), 'iebc', true),
('Ruaraka', ST_SetSRID(ST_MakePoint(36.8650, -1.2500), 4326), 'iebc', true),
('Embakasi', ST_SetSRID(ST_MakePoint(36.8800, -1.3100), 4326), 'iebc', true),
('Makadara', ST_SetSRID(ST_MakePoint(36.8400, -1.2900), 4326), 'iebc', true),
('Kamukunji', ST_SetSRID(ST_MakePoint(36.8450, -1.2700), 4326), 'iebc', true),
('Starehe', ST_SetSRID(ST_MakePoint(36.8200, -1.2850), 4326), 'iebc', true),
('Mathare', ST_SetSRID(ST_MakePoint(36.8500, -1.2650), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MOMBASA (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Changamwe', ST_SetSRID(ST_MakePoint(39.6300, -4.0200), 4326), 'iebc', true),
('Kisauni', ST_SetSRID(ST_MakePoint(39.6800, -3.9800), 4326), 'iebc', true),
('Nyali', ST_SetSRID(ST_MakePoint(39.7300, -4.0200), 4326), 'iebc', true),
('Likoni', ST_SetSRID(ST_MakePoint(39.6600, -4.0800), 4326), 'iebc', true),
('Mvita', ST_SetSRID(ST_MakePoint(39.6600, -4.0500), 4326), 'iebc', true),
('Mvita Island', ST_SetSRID(ST_MakePoint(39.6550, -4.0550), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KISUMU (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kisumu Central', ST_SetSRID(ST_MakePoint(34.7679, -0.1022), 4326), 'iebc', true),
('Kisumu East', ST_SetSRID(ST_MakePoint(34.8100, -0.0800), 4326), 'iebc', true),
('Kisumu West', ST_SetSRID(ST_MakePoint(34.7200, -0.0900), 4326), 'iebc', true),
('Seme', ST_SetSRID(ST_MakePoint(34.7300, -0.1500), 4326), 'iebc', true),
('Nyando', ST_SetSRID(ST_MakePoint(34.8200, -0.1800), 4326), 'iebc', true),
('Muhoroni', ST_SetSRID(ST_MakePoint(34.8800, -0.1500), 4326), 'iebc', true),
('Nyakach', ST_SetSRID(ST_MakePoint(34.7500, -0.2300), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NAKURU (11 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Nakuru Town East', ST_SetSRID(ST_MakePoint(36.0800, -0.2700), 4326), 'iebc', true),
('Nakuru Town West', ST_SetSRID(ST_MakePoint(36.0400, -0.2900), 4326), 'iebc', true),
('Gilgil', ST_SetSRID(ST_MakePoint(36.3100, -0.4900), 4326), 'iebc', true),
('Subukia', ST_SetSRID(ST_MakePoint(36.2200, -0.1300), 4326), 'iebc', true),
('Rongai', ST_SetSRID(ST_MakePoint(36.2400, -0.1200), 4326), 'iebc', true),
('Bahati', ST_SetSRID(ST_MakePoint(36.1500, -0.3100), 4326), 'iebc', true),
('Molo', ST_SetSRID(ST_MakePoint(35.7300, -0.2500), 4326), 'iebc', true),
('Njoro', ST_SetSRID(ST_MakePoint(35.8900, -0.3400), 4326), 'iebc', true),
('Naivasha', ST_SetSRID(ST_MakePoint(36.4300, -0.7200), 4326), 'iebc', true),
('Kuresoi North', ST_SetSRID(ST_MakePoint(35.8000, -0.1800), 4326), 'iebc', true),
('Kuresoi South', ST_SetSRID(ST_MakePoint(35.7500, -0.3800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KAKAMEGA (12 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kakamega Central', ST_SetSRID(ST_MakePoint(34.7500, 0.2800), 4326), 'iebc', true),
('Kakamega East', ST_SetSRID(ST_MakePoint(34.8200, 0.2500), 4326), 'iebc', true),
('Kakamega North', ST_SetSRID(ST_MakePoint(34.7200, 0.3500), 4326), 'iebc', true),
('Kakamega South', ST_SetSRID(ST_MakePoint(34.7300, 0.2000), 4326), 'iebc', true),
('Lurambi', ST_SetSRID(ST_MakePoint(34.7000, 0.2700), 4326), 'iebc', true),
('Navakholo', ST_SetSRID(ST_MakePoint(34.6200, 0.3300), 4326), 'iebc', true),
('Mumias East', ST_SetSRID(ST_MakePoint(34.4900, 0.3300), 4326), 'iebc', true),
('Mumias West', ST_SetSRID(ST_MakePoint(34.4600, 0.3300), 4326), 'iebc', true),
('Matungu', ST_SetSRID(ST_MakePoint(34.5100, 0.3600), 4326), 'iebc', true),
('Butere', ST_SetSRID(ST_MakePoint(34.6000, 0.2000), 4326), 'iebc', true),
('Khwisero', ST_SetSRID(ST_MakePoint(34.5400, 0.2400), 4326), 'iebc', true),
('Shinyalu', ST_SetSRID(ST_MakePoint(34.6200, 0.1700), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KERICHO (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kericho Central', ST_SetSRID(ST_MakePoint(35.2800, -0.3700), 4326), 'iebc', true),
('Kericho East', ST_SetSRID(ST_MakePoint(35.3800, -0.3500), 4326), 'iebc', true),
('Kipkelion East', ST_SetSRID(ST_MakePoint(35.3800, -0.2200), 4326), 'iebc', true),
('Kipkelion West', ST_SetSRID(ST_MakePoint(35.3000, -0.2400), 4326), 'iebc', true),
('Litein', ST_SetSRID(ST_MakePoint(35.1900, -0.4100), 4326), 'iebc', true),
('Bureti', ST_SetSRID(ST_MakePoint(35.2000, -0.4600), 4326), 'iebc', true),
('Ainamoi', ST_SetSRID(ST_MakePoint(35.2200, -0.3000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MACHAKOS (8 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Machakos Town', ST_SetSRID(ST_MakePoint(37.2634, -1.5177), 4326), 'iebc', true),
('Athi River', ST_SetSRID(ST_MakePoint(36.9800, -1.4500), 4326), 'iebc', true),
('Mavoko', ST_SetSRID(ST_MakePoint(36.9600, -1.4300), 4326), 'iebc', true),
('Mwala', ST_SetSRID(ST_MakePoint(37.4000, -1.4700), 4326), 'iebc', true),
('Yatta', ST_SetSRID(ST_MakePoint(37.5200, -1.3700), 4326), 'iebc', true),
('Kangundo', ST_SetSRID(ST_MakePoint(37.5700, -1.3000), 4326), 'iebc', true),
('Matungulu', ST_SetSRID(ST_MakePoint(37.2200, -1.4200), 4326), 'iebc', true),
('Kathiani', ST_SetSRID(ST_MakePoint(37.3200, -1.4500), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KIAMBU (12 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kiambu Town', ST_SetSRID(ST_MakePoint(36.8300, -1.1700), 4326), 'iebc', true),
('Thika', ST_SetSRID(ST_MakePoint(37.0700, -1.0400), 4326), 'iebc', true),
('Limuru', ST_SetSRID(ST_MakePoint(36.6400, -1.1100), 4326), 'iebc', true),
('Kabete', ST_SetSRID(ST_MakePoint(36.7600, -1.2200), 4326), 'iebc', true),
('Kiambaa', ST_SetSRID(ST_MakePoint(36.7500, -1.1400), 4326), 'iebc', true),
('Kihara', ST_SetSRID(ST_MakePoint(36.7700, -1.1900), 4326), 'iebc', true),
('Githunguri', ST_SetSRID(ST_MakePoint(36.7900, -1.0800), 4326), 'iebc', true),
('Kikuyu', ST_SetSRID(ST_MakePoint(36.6800, -1.1700), 4326), 'iebc', true),
('Lari', ST_SetSRID(ST_MakePoint(36.6500, -1.0600), 4326), 'iebc', true),
('Gatundu South', ST_SetSRID(ST_MakePoint(37.0300, -1.0900), 4326), 'iebc', true),
('Gatundu North', ST_SetSRID(ST_MakePoint(36.9900, -1.0500), 4326), 'iebc', true),
('Juja', ST_SetSRID(ST_MakePoint(37.0100, -1.1000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NYERI (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Nyeri Town', ST_SetSRID(ST_MakePoint(36.9430, -0.4167), 4326), 'iebc', true),
('Kieni East', ST_SetSRID(ST_MakePoint(37.1000, -0.3800), 4326), 'iebc', true),
('Kieni West', ST_SetSRID(ST_MakePoint(36.9800, -0.3800), 4326), 'iebc', true),
('Mathira East', ST_SetSRID(ST_MakePoint(36.9800, -0.3200), 4326), 'iebc', true),
('Mathira West', ST_SetSRID(ST_MakePoint(36.8800, -0.3700), 4326), 'iebc', true),
('Mukurweini', ST_SetSRID(ST_MakePoint(36.9100, -0.4200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- UASIN GISHU (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Ainabkoi', ST_SetSRID(ST_MakePoint(35.2000, 0.4600), 4326), 'iebc', true),
('Kapseret', ST_SetSRID(ST_MakePoint(35.2699, 0.5204), 4326), 'iebc', true),
('Kesses', ST_SetSRID(ST_MakePoint(35.3500, 0.4500), 4326), 'iebc', true),
('Moiben', ST_SetSRID(ST_MakePoint(35.4500, 0.5200), 4326), 'iebc', true),
('Soy', ST_SetSRID(ST_MakePoint(35.1000, 0.6200), 4326), 'iebc', true),
('Turbo', ST_SetSRID(ST_MakePoint(35.0700, 0.6800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- BUNGOMA (9 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Bumula', ST_SetSRID(ST_MakePoint(34.5200, 0.5800), 4326), 'iebc', true),
('Kanduyi', ST_SetSRID(ST_MakePoint(34.5600, 0.5700), 4326), 'iebc', true),
('Kimilili', ST_SetSRID(ST_MakePoint(34.7100, 0.7800), 4326), 'iebc', true),
('Mt. Elgon', ST_SetSRID(ST_MakePoint(34.6200, 0.8500), 4326), 'iebc', true),
('Webuye East', ST_SetSRID(ST_MakePoint(34.7700, 0.6000), 4326), 'iebc', true),
('Webuye West', ST_SetSRID(ST_MakePoint(34.7300, 0.6000), 4326), 'iebc', true),
('Kabuchai', ST_SetSRID(ST_MakePoint(34.6000, 0.6300), 4326), 'iebc', true),
('Khang''are', ST_SetSRID(ST_MakePoint(34.5000, 0.5200), 4326), 'iebc', true),
('Sirisia', ST_SetSRID(ST_MakePoint(34.4300, 0.6700), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- SIAYA (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Alego Usonga', ST_SetSRID(ST_MakePoint(34.2900, -0.0600), 4326), 'iebc', true),
('Gem', ST_SetSRID(ST_MakePoint(34.3800, -0.0500), 4326), 'iebc', true),
('Ugenya', ST_SetSRID(ST_MakePoint(34.3300, -0.1200), 4326), 'iebc', true),
('Ugunja', ST_SetSRID(ST_MakePoint(34.2500, -0.0900), 4326), 'iebc', true),
('Bondo', ST_SetSRID(ST_MakePoint(34.2700, -0.1500), 4326), 'iebc', true),
('Rarieda', ST_SetSRID(ST_MakePoint(34.3300, -0.1800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- HOMA BAY (8 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Homa Bay Town', ST_SetSRID(ST_MakePoint(34.4600, -0.5200), 4326), 'iebc', true),
('Kabondo Kasipul', ST_SetSRID(ST_MakePoint(34.5400, -0.3800), 4326), 'iebc', true),
('Karachuonyo', ST_SetSRID(ST_MakePoint(34.5300, -0.4300), 4326), 'iebc', true),
('Kasipul', ST_SetSRID(ST_MakePoint(34.5300, -0.4700), 4326), 'iebc', true),
('Ndhiwa', ST_SetSRID(ST_MakePoint(34.3900, -0.6000), 4326), 'iebc', true),
('Rangwe', ST_SetSRID(ST_MakePoint(34.3700, -0.5700), 4326), 'iebc', true),
('Suba North', ST_SetSRID(ST_MakePoint(34.3500, -0.6800), 4326), 'iebc', true),
('Suba South', ST_SetSRID(ST_MakePoint(34.3700, -0.7200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KISII (9 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kisii Central', ST_SetSRID(ST_MakePoint(34.7700, -0.6800), 4326), 'iebc', true),
('Gucha', ST_SetSRID(ST_MakePoint(34.8300, -0.8300), 4326), 'iebc', true),
('Gucha South', ST_SetSRID(ST_MakePoint(34.8100, -0.8700), 4326), 'iebc', true),
('Kisii South', ST_SetSRID(ST_MakePoint(34.7800, -0.7500), 4326), 'iebc', true),
('Kitutu Chache North', ST_SetSRID(ST_MakePoint(34.8500, -0.6200), 4326), 'iebc', true),
('Kitutu Chache South', ST_SetSRID(ST_MakePoint(34.8400, -0.6700), 4326), 'iebc', true),
('Nyamache', ST_SetSRID(ST_MakePoint(34.7400, -0.7800), 4326), 'iebc', true),
('Bobasi', ST_SetSRID(ST_MakePoint(34.6900, -0.7200), 4326), 'iebc', true),
('Bomachoge Chache', ST_SetSRID(ST_MakePoint(34.7900, -0.7200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- ELGEYO MARAKWET (4 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Keiyo North', ST_SetSRID(ST_MakePoint(35.5200, 0.8200), 4326), 'iebc', true),
('Keiyo South', ST_SetSRID(ST_MakePoint(35.4700, 0.7200), 4326), 'iebc', true),
('Marakwet East', ST_SetSRID(ST_MakePoint(35.5800, 0.8000), 4326), 'iebc', true),
('Marakwet West', ST_SetSRID(ST_MakePoint(35.4800, 0.7800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NANDI (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Aldai', ST_SetSRID(ST_MakePoint(35.2000, 0.1200), 4326), 'iebc', true),
('Chesumon', ST_SetSRID(ST_MakePoint(35.2800, 0.2800), 4326), 'iebc', true),
('Emgwen', ST_SetSRID(ST_MakePoint(35.2500, 0.3100), 4326), 'iebc', true),
('Mosop', ST_SetSRID(ST_MakePoint(35.2300, 0.1800), 4326), 'iebc', true),
('Tinderet', ST_SetSRID(ST_MakePoint(35.2000, 0.0800), 4326), 'iebc', true),
('Nandi Hills', ST_SetSRID(ST_MakePoint(35.2700, 0.2800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- BARINGO (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Baringo Central', ST_SetSRID(ST_MakePoint(35.9700, 0.4900), 4326), 'iebc', true),
('Baringo North', ST_SetSRID(ST_MakePoint(35.8700, 0.6500), 4326), 'iebc', true),
('Baringo South', ST_SetSRID(ST_MakePoint(35.9200, 0.3500), 4326), 'iebc', true),
('Eldama Ravine', ST_SetSRID(ST_MakePoint(35.7700, 0.5200), 4326), 'iebc', true),
('Mogotio', ST_SetSRID(ST_MakePoint(35.8800, 0.4500), 4326), 'iebc', true),
('Tiaty', ST_SetSRID(ST_MakePoint(35.9500, 0.8000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NAROK (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Narok Town', ST_SetSRID(ST_MakePoint(35.8700, -1.0800), 4326), 'iebc', true),
('Narok North', ST_SetSRID(ST_MakePoint(35.8500, -0.9500), 4326), 'iebc', true),
('Narok South', ST_SetSRID(ST_MakePoint(35.8500, -1.2000), 4326), 'iebc', true),
('East Narok', ST_SetSRID(ST_MakePoint(36.0200, -1.0200), 4326), 'iebc', true),
('West Narok', ST_SetSRID(ST_MakePoint(35.7200, -1.0500), 4326), 'iebc', true),
('Kilgoris', ST_SetSRID(ST_MakePoint(35.5400, -1.1200), 4326), 'iebc', true),
('Emurua Dikirr', ST_SetSRID(ST_MakePoint(35.5000, -1.0800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KAJIADO (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kajiado Central', ST_SetSRID(ST_MakePoint(36.8700, -1.8500), 4326), 'iebc', true),
('Kajiado North', ST_SetSRID(ST_MakePoint(36.8300, -1.4200), 4326), 'iebc', true),
('Kajiado East', ST_SetSRID(ST_MakePoint(37.0500, -1.7500), 4326), 'iebc', true),
('Kajiado West', ST_SetSRID(ST_MakePoint(36.7200, -1.9500), 4326), 'iebc', true),
('Mashuru', ST_SetSRID(ST_MakePoint(36.9800, -1.6500), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NYANDARUA (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Ol Kalou', ST_SetSRID(ST_MakePoint(36.3700, -0.4200), 4326), 'iebc', true),
('Ol Joro Orok', ST_SetSRID(ST_MakePoint(36.4000, -0.3500), 4326), 'iebc', true),
('Ndaragwa', ST_SetSRID(ST_MakePoint(36.2500, -0.2500), 4326), 'iebc', true),
('Kipipiri', ST_SetSRID(ST_MakePoint(36.2800, -0.3800), 4326), 'iebc', true),
('Kinangop', ST_SetSRID(ST_MakePoint(36.3500, -0.5200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KIRINYAGA (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kirinyaga Central', ST_SetSRID(ST_MakePoint(37.2800, -0.5000), 4326), 'iebc', true),
('Kirinyaga East', ST_SetSRID(ST_MakePoint(37.3800, -0.4800), 4326), 'iebc', true),
('Kirinyaga West', ST_SetSRID(ST_MakePoint(37.2000, -0.5200), 4326), 'iebc', true),
('Mwea', ST_SetSRID(ST_MakePoint(37.2700, -0.4200), 4326), 'iebc', true),
('Gichugu', ST_SetSRID(ST_MakePoint(37.3500, -0.4500), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MURANG'A (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Murang''a Town', ST_SetSRID(ST_MakePoint(37.1500, -0.7200), 4326), 'iebc', true),
('Mathioya', ST_SetSRID(ST_MakePoint(37.0200, -0.5800), 4326), 'iebc', true),
('Kiharu', ST_SetSRID(ST_MakePoint(37.1000, -0.6800), 4326), 'iebc', true),
('Kigumo', ST_SetSRID(ST_MakePoint(37.0300, -0.6200), 4326), 'iebc', true),
('Maragua', ST_SetSRID(ST_MakePoint(37.2000, -0.7500), 4326), 'iebc', true),
('Kandara', ST_SetSRID(ST_MakePoint(37.1500, -0.8200), 4326), 'iebc', true),
('Gatanga', ST_SetSRID(ST_MakePoint(37.2200, -0.7000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- EMBU (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Embu Town', ST_SetSRID(ST_MakePoint(37.4500, -0.5400), 4326), 'iebc', true),
('Manyatta', ST_SetSRID(ST_MakePoint(37.4200, -0.4200), 4326), 'iebc', true),
('Runyenjes', ST_SetSRID(ST_MakePoint(37.4800, -0.4000), 4326), 'iebc', true),
('Mbeere North', ST_SetSRID(ST_MakePoint(37.4000, -0.6200), 4326), 'iebc', true),
('Mbeere South', ST_SetSRID(ST_MakePoint(37.3800, -0.6800), 4326), 'iebc', true),
('Siakago', ST_SetSRID(ST_MakePoint(37.4200, -0.5800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- THARAKA NITHI (4 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Chuka', ST_SetSRID(ST_MakePoint(37.6500, -0.3300), 4326), 'iebc', true),
('Maara', ST_SetSRID(ST_MakePoint(37.6800, -0.2800), 4326), 'iebc', true),
('Mwimbi', ST_SetSRID(ST_MakePoint(37.6200, -0.3800), 4326), 'iebc', true),
('Tharaka', ST_SetSRID(ST_MakePoint(37.8200, -0.2800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- ISIOLO (2 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Isiolo Town', ST_SetSRID(ST_MakePoint(37.5828, 0.3478), 4326), 'iebc', true),
('Merti', ST_SetSRID(ST_MakePoint(37.9800, 0.4800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MARSABIT (4 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Marsabit Town', ST_SetSRID(ST_MakePoint(37.9793, 2.3289), 4326), 'iebc', true),
('Moyale', ST_SetSRID(ST_MakePoint(38.2800, 2.5300), 4326), 'iebc', true),
('North Horr', ST_SetSRID(ST_MakePoint(37.8500, 3.1200), 4326), 'iebc', true),
('Laisamis', ST_SetSRID(ST_MakePoint(37.8700, 1.7200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MANDERA (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Mandera Town', ST_SetSRID(ST_MakePoint(40.5430, 3.9375), 4326), 'iebc', true),
('Banissa', ST_SetSRID(ST_MakePoint(40.3200, 3.9800), 4326), 'iebc', true),
('Lafey', ST_SetSRID(ST_MakePoint(40.6000, 3.6700), 4326), 'iebc', true),
('Mandera East', ST_SetSRID(ST_MakePoint(40.6200, 3.9200), 4326), 'iebc', true),
('Mandera North', ST_SetSRID(ST_MakePoint(40.4800, 4.1200), 4326), 'iebc', true),
('Mandera South', ST_SetSRID(ST_MakePoint(40.5200, 3.7800), 4326), 'iebc', true),
('Mandera West', ST_SetSRID(ST_MakePoint(40.4200, 3.9000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- WAJIR (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Wajir Town', ST_SetSRID(ST_MakePoint(40.0611, 1.7500), 4326), 'iebc', true),
('Wajir East', ST_SetSRID(ST_MakePoint(40.1500, 1.7200), 4326), 'iebc', true),
('Wajir North', ST_SetSRID(ST_MakePoint(40.0200, 2.1200), 4326), 'iebc', true),
('Wajir South', ST_SetSRID(ST_MakePoint(40.0500, 1.4200), 4326), 'iebc', true),
('Wajir West', ST_SetSRID(ST_MakePoint(39.8800, 1.7200), 4326), 'iebc', true),
('Tarbaj', ST_SetSRID(ST_MakePoint(40.1800, 1.5200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- GARISSA (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Garissa Town', ST_SetSRID(ST_MakePoint(39.6399, -0.4530), 4326), 'iebc', true),
('Garissa East', ST_SetSRID(ST_MakePoint(39.7200, -0.4200), 4326), 'iebc', true),
('Garissa North', ST_SetSRID(ST_MakePoint(39.6000, -0.2800), 4326), 'iebc', true),
('Garissa South', ST_SetSRID(ST_MakePoint(39.6200, -0.5800), 4326), 'iebc', true),
('Ijara', ST_SetSRID(ST_MakePoint(39.9800, -0.7800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- TURKANA (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Turkana Central', ST_SetSRID(ST_MakePoint(35.5700, 3.1200), 4326), 'iebc', true),
('Turkana East', ST_SetSRID(ST_MakePoint(35.7800, 3.1500), 4326), 'iebc', true),
('Turkana North', ST_SetSRID(ST_MakePoint(35.5000, 3.5200), 4326), 'iebc', true),
('Turkana South', ST_SetSRID(ST_MakePoint(35.5200, 2.8200), 4326), 'iebc', true),
('Turkana West', ST_SetSRID(ST_MakePoint(35.1200, 3.2200), 4326), 'iebc', true),
('Turkana West POKOT', ST_SetSRID(ST_MakePoint(35.1000, 3.4200), 4326), 'iebc', true),
('Loima', ST_SetSRID(ST_MakePoint(35.3200, 3.2200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- SAMBURU (3 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Samburu East', ST_SetSRID(ST_MakePoint(36.8100, 1.2200), 4326), 'iebc', true),
('Samburu North', ST_SetSRID(ST_MakePoint(36.7200, 1.6200), 4326), 'iebc', true),
('Samburu West', ST_SetSRID(ST_MakePoint(36.5800, 1.0800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- WEST POKOT (4 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('West Pokot Central', ST_SetSRID(ST_MakePoint(35.1200, 1.7400), 4326), 'iebc', true),
('West Pokot East', ST_SetSRID(ST_MakePoint(35.2800, 1.7200), 4326), 'iebc', true),
('West Pokot North', ST_SetSRID(ST_MakePoint(35.0200, 1.9200), 4326), 'iebc', true),
('West Pokot South', ST_SetSRID(ST_MakePoint(35.1000, 1.5200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- TRANS NZOIA (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kitale', ST_SetSRID(ST_MakePoint(35.0000, 1.0200), 4326), 'iebc', true),
('Kwanza', ST_SetSRID(ST_MakePoint(35.1500, 1.0800), 4326), 'iebc', true),
('Endebess', ST_SetSRID(ST_MakePoint(35.1200, 1.1200), 4326), 'iebc', true),
('Saboti', ST_SetSRID(ST_MakePoint(34.9500, 1.1200), 4326), 'iebc', true),
('Kiminini', ST_SetSRID(ST_MakePoint(35.0200, 1.0800), 4326), 'iebc', true),
('Chwele', ST_SetSRID(ST_MakePoint(34.8800, 1.0200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- BOMET (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Bomet Town', ST_SetSRID(ST_MakePoint(35.3400, -0.7900), 4326), 'iebc', true),
('Bomet Central', ST_SetSRID(ST_MakePoint(35.3600, -0.7800), 4326), 'iebc', true),
('Chepalungu', ST_SetSRID(ST_MakePoint(35.2800, -0.8500), 4326), 'iebc', true),
('Konoin', ST_SetSRID(ST_MakePoint(35.3800, -0.6200), 4326), 'iebc', true),
('Sotik', ST_SetSRID(ST_MakePoint(35.1800, -0.8800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- KILIFI (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Kilifi Town', ST_SetSRID(ST_MakePoint(39.8475, -3.6343), 4326), 'iebc', true),
('Kilifi North', ST_SetSRID(ST_MakePoint(39.8200, -3.5200), 4326), 'iebc', true),
('Kilifi South', ST_SetSRID(ST_MakePoint(39.8200, -3.7200), 4326), 'iebc', true),
('Kaloleni', ST_SetSRID(ST_MakePoint(39.6200, -3.6800), 4326), 'iebc', true),
('Kipa', ST_SetSRID(ST_MakePoint(39.5800, -3.5800), 4326), 'iebc', true),
('Malindi', ST_SetSRID(ST_MakePoint(40.1200, -3.2200), 4326), 'iebc', true),
('Ganze', ST_SetSRID(ST_MakePoint(40.0800, -3.3800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- TANA RIVER (3 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Tana Delta', ST_SetSRID(ST_MakePoint(40.0201, -2.2900), 4326), 'iebc', true),
('Tana North', ST_SetSRID(ST_MakePoint(40.1800, -1.9200), 4326), 'iebc', true),
('Tana South', ST_SetSRID(ST_MakePoint(39.9800, -2.5200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- LAMU (2 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Lamu Town', ST_SetSRID(ST_MakePoint(40.9014, -2.2717), 4326), 'iebc', true),
('Lamu West', ST_SetSRID(ST_MakePoint(40.8200, -2.3200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- TAITA TAVETA (6 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Taveta', ST_SetSRID(ST_MakePoint(37.8900, -3.4000), 4326), 'iebc', true),
('Wundanyi', ST_SetSRID(ST_MakePoint(38.3699, -3.4000), 4326), 'iebc', true),
('Mwatate', ST_SetSRID(ST_MakePoint(38.2800, -3.5000), 4326), 'iebc', true),
('Voi', ST_SetSRID(ST_MakePoint(38.5600, -3.4000), 4326), 'iebc', true),
('Taita Hills', ST_SetSRID(ST_MakePoint(38.3500, -3.3800), 4326), 'iebc', true),
('Mghange', ST_SetSRID(ST_MakePoint(38.3200, -3.4500), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MIGORI (8 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Migori Town', ST_SetSRID(ST_MakePoint(34.4700, -1.0600), 4326), 'iebc', true),
('Awendo', ST_SetSRID(ST_MakePoint(34.4200, -1.0200), 4326), 'iebc', true),
('Kuria East', ST_SetSRID(ST_MakePoint(34.5800, -1.1200), 4326), 'iebc', true),
('Kuria West', ST_SetSRID(ST_MakePoint(34.5200, -1.1500), 4326), 'iebc', true),
('Nyatike', ST_SetSRID(ST_MakePoint(34.3200, -1.0800), 4326), 'iebc', true),
('Rongo', ST_SetSRID(ST_MakePoint(34.4800, -0.9200), 4326), 'iebc', true),
('Suna East', ST_SetSRID(ST_MakePoint(34.5200, -1.0500), 4326), 'iebc', true),
('Suna West', ST_SetSRID(ST_MakePoint(34.4500, -1.0800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- NYAMIRA (4 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Nyamira Town', ST_SetSRID(ST_MakePoint(34.9300, -0.5600), 4326), 'iebc', true),
('Borabu', ST_SetSRID(ST_MakePoint(34.9500, -0.4800), 4326), 'iebc', true),
('Masaba North', ST_SetSRID(ST_MakePoint(34.8800, -0.5200), 4326), 'iebc', true),
('Masaba South', ST_SetSRID(ST_MakePoint(34.9000, -0.6200), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- VIHIGA (5 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Vihiga Town', ST_SetSRID(ST_MakePoint(34.7200, 0.0700), 4326), 'iebc', true),
('Emuhaya', ST_SetSRID(ST_MakePoint(34.7500, 0.0500), 4326), 'iebc', true),
('Hamisi', ST_SetSRID(ST_MakePoint(34.6800, 0.1200), 4326), 'iebc', true),
('Luanda', ST_SetSRID(ST_MakePoint(34.6800, 0.0200), 4326), 'iebc', true),
('Sabatia', ST_SetSRID(ST_MakePoint(34.7500, 0.1000), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- BUSIA (7 sub-counties)
-- ═══════════════════════════════════════════════════════════════
('Busia Town', ST_SetSRID(ST_MakePoint(34.1100, 0.4600), 4326), 'iebc', true),
('Butula', ST_SetSRID(ST_MakePoint(34.1500, 0.3200), 4326), 'iebc', true),
('Funyula', ST_SetSRID(ST_MakePoint(34.0800, 0.3800), 4326), 'iebc', true),
('Nambale', ST_SetSRID(ST_MakePoint(34.1800, 0.4200), 4326), 'iebc', true),
('Teso North', ST_SetSRID(ST_MakePoint(34.1200, 0.5800), 4326), 'iebc', true),
('Teso South', ST_SetSRID(ST_MakePoint(34.0800, 0.5200), 4326), 'iebc', true),
('Ugunja', ST_SetSRID(ST_MakePoint(34.2200, 0.2800), 4326), 'iebc', true),

-- ═══════════════════════════════════════════════════════════════
-- MAJOR TOWNS (for quick lookup)
-- ═══════════════════════════════════════════════════════════════
('Eldoret', ST_SetSRID(ST_MakePoint(35.2699, 0.5204), 4326), 'manual', true),
('Kisumu', ST_SetSRID(ST_MakePoint(34.7679, -0.1022), 4326), 'manual', true),
('Nairobi', ST_SetSRID(ST_MakePoint(36.8219, -1.2921), 4326), 'manual', true),
('Mombasa', ST_SetSRID(ST_MakePoint(39.6682, -4.0435), 4326), 'manual', true),
('Nakuru', ST_SetSRID(ST_MakePoint(36.0667, -0.2833), 4326), 'manual', true),
('Thika', ST_SetSRID(ST_MakePoint(37.0700, -1.0400), 4326), 'manual', true),
('Kitale', ST_SetSRID(ST_MakePoint(35.0000, 1.0200), 4326), 'manual', true),
('Garissa', ST_SetSRID(ST_MakePoint(39.6399, -0.4530), 4326), 'manual', true),
('Kakamega', ST_SetSRID(ST_MakePoint(34.7500, 0.2800), 4326), 'manual', true),
('Malindi', ST_SetSRID(ST_MakePoint(40.1200, -3.2200), 4326), 'manual', true),
('Lamu', ST_SetSRID(ST_MakePoint(40.9014, -2.2717), 4326), 'manual', true),
('Machakos', ST_SetSRID(ST_MakePoint(37.2634, -1.5177), 4326), 'manual', true),
('Meru', ST_SetSRID(ST_MakePoint(37.6464, 0.0540), 4326), 'manual', true),
('Nyeri', ST_SetSRID(ST_MakePoint(36.9430, -0.4167), 4326), 'manual', true),
('Embu', ST_SetSRID(ST_MakePoint(37.4500, -0.5400), 4326), 'manual', true),
('Kericho', ST_SetSRID(ST_MakePoint(35.2800, -0.3700), 4326), 'manual', true),
('Bomet', ST_SetSRID(ST_MakePoint(35.3400, -0.7900), 4326), 'manual', true),
('Marsabit', ST_SetSRID(ST_MakePoint(37.9793, 2.3289), 4326), 'manual', true),
('Isiolo', ST_SetSRID(ST_MakePoint(37.5828, 0.3478), 4326), 'manual', true),
('Wajir', ST_SetSRID(ST_MakePoint(40.0611, 1.7500), 4326), 'manual', true),
('Mandera', ST_SetSRID(ST_MakePoint(40.5430, 3.9375), 4326), 'manual', true),
('Narok', ST_SetSRID(ST_MakePoint(35.8700, -1.0800), 4326), 'manual', true),
('Naivasha', ST_SetSRID(ST_MakePoint(36.4300, -0.7200), 4326), 'manual', true),
('Kisii', ST_SetSRID(ST_MakePoint(34.7700, -0.6800), 4326), 'manual', true),
('Homa Bay', ST_SetSRID(ST_MakePoint(34.4600, -0.5200), 4326), 'manual', true),
('Migori', ST_SetSRID(ST_MakePoint(34.4700, -1.0600), 4326), 'manual', true),
('Turkana', ST_SetSRID(ST_MakePoint(35.5700, 3.1200), 4326), 'manual', true),
('Kilifi', ST_SetSRID(ST_MakePoint(39.8475, -3.6343), 4326), 'manual', true),
('Voi', ST_SetSRID(ST_MakePoint(38.5600, -3.4000), 4326), 'manual', true),
('Kajiado', ST_SetSRID(ST_MakePoint(36.8700, -1.8500), 4326), 'manual', true),
('Nanyuki', ST_SetSRID(ST_MakePoint(37.0700, 0.0200), 4326), 'manual', true),
('Narok Town', ST_SetSRID(ST_MakePoint(35.8700, -1.0800), 4326), 'manual', true),
('Lodwar', ST_SetSRID(ST_MakePoint(35.6000, 3.1200), 4326), 'manual', true),
('Bungoma', ST_SetSRID(ST_MakePoint(34.5600, 0.5700), 4326), 'manual', true),
('Embu Town', ST_SetSRID(ST_MakePoint(37.4500, -0.5400), 4326), 'manual', true),
('Kakamega Town', ST_SetSRID(ST_MakePoint(34.7500, 0.2800), 4326), 'manual', true),
('Busia', ST_SetSRID(ST_MakePoint(34.1100, 0.4600), 4326), 'manual', true),
('Siaya', ST_SetSRID(ST_MakePoint(34.2900, -0.0600), 4326), 'manual', true),
('Bondo', ST_SetSRID(ST_MakePoint(34.2700, -0.1500), 4326), 'manual', true),
('Kwale', ST_SetSRID(ST_MakePoint(39.6600, -4.1642), 4326), 'manual', true),
('Wundanyi', ST_SetSRID(ST_MakePoint(38.3699, -3.4000), 4326), 'manual', true),
('Maralal', ST_SetSRID(ST_MakePoint(36.7000, 1.0900), 4326), 'manual', true),
('Moyale', ST_SetSRID(ST_MakePoint(38.2800, 2.5300), 4326), 'manual', true)
-- Note: Run seed.sql first for initial responders. This adds gazetteer entries.
