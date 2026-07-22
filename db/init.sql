CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE incident_groups (
    id SERIAL PRIMARY KEY,
    centroid GEOMETRY(Point, 4326) NOT NULL,
    summary_text TEXT,
    geohash VARCHAR(7),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_incident_groups_spatial ON incident_groups USING GIST(centroid);
CREATE INDEX idx_incident_groups_geohash ON incident_groups(geohash);

CREATE TABLE raw_feeds (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source VARCHAR(30) NOT NULL CHECK (source IN ('SMS','X','USHAHIDI','RADIO','WEB','TEST')),
    payload_text TEXT NOT NULL,
    sender_meta JSONB NOT NULL,
    processed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_raw_feeds_created_at ON raw_feeds(created_at);
CREATE INDEX idx_raw_feeds_unprocessed ON raw_feeds(processed, created_at) WHERE processed = FALSE;

CREATE TABLE tactical_incidents (
    id SERIAL PRIMARY KEY,
    raw_feed_id UUID REFERENCES raw_feeds(id) ON DELETE SET NULL,
    incident_group_id INTEGER,
    primary_disaster_type VARCHAR(30) NOT NULL CHECK (primary_disaster_type IN ('FLOOD','FIRE','MEDICAL','LANDSLIDE','STRUCTURE_COLLAPSE','OTHER')),
    all_disaster_types VARCHAR(30)[] NOT NULL,
    urgency_level VARCHAR(15) NOT NULL CHECK (urgency_level IN ('LOW','MEDIUM','CRITICAL')),
    extracted_landmark VARCHAR(255),
    extracted_location_raw TEXT,
    geocoded_address TEXT,
    geom_location GEOMETRY(Point, 4326),
    admin_level_1 VARCHAR(100),
    admin_level_2 VARCHAR(100),
    admin_level_3 VARCHAR(100),
    confidence_score FLOAT DEFAULT 0.0,
    resolved_status BOOLEAN DEFAULT FALSE,
    resolved_by VARCHAR(100),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_incidents_spatial ON tactical_incidents USING GIST(geom_location);
CREATE INDEX idx_incidents_urgency ON tactical_incidents(urgency_level, created_at DESC);
CREATE INDEX idx_incidents_disaster ON tactical_incidents(primary_disaster_type, created_at DESC);
CREATE INDEX idx_incidents_resolved ON tactical_incidents(resolved_status, created_at);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_incidents_updated_at
    BEFORE UPDATE ON tactical_incidents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE incident_groups ADD COLUMN first_incident_id INTEGER
    REFERENCES tactical_incidents(id) ON DELETE SET NULL;

CREATE TABLE cot_transmissions (
    id SERIAL PRIMARY KEY,
    incident_id INT REFERENCES tactical_incidents(id) ON DELETE CASCADE,
    cot_uid VARCHAR(100) UNIQUE NOT NULL,
    xml_payload TEXT NOT NULL,
    cot_type VARCHAR(50) NOT NULL,
    target_server VARCHAR(100),
    delivery_status VARCHAR(20) DEFAULT 'pending',
    sent_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_cot_incident ON cot_transmissions(incident_id);

CREATE TABLE responders (
    id SERIAL PRIMARY KEY,
    organization VARCHAR(100) NOT NULL,
    contact_info JSONB NOT NULL,
    notification_prefs JSONB DEFAULT '{"sms":true, "email":false}',
    operational_bounds GEOMETRY(Polygon, 4326),
    active BOOLEAN DEFAULT TRUE,
    last_seen TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_responders_bounds ON responders USING GIST(operational_bounds);

CREATE TABLE local_gazetteer (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    aliases TEXT[],
    geom GEOMETRY(Point, 4326),
    source VARCHAR(50),
    verified BOOLEAN DEFAULT FALSE
);
CREATE INDEX idx_gazetteer_name_trgm ON local_gazetteer USING GIN (name gin_trgm_ops);
CREATE INDEX idx_gazetteer_spatial ON local_gazetteer USING GIST(geom);