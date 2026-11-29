
-- =====================================================
-- MAPUP: GEOFENCING & REAL-TIME ALERT SYSTEM
-- Database: PostgreSQL + PostGIS
-- =====================================================

CREATE EXTENSION IF NOT EXISTS postgis;

-- =====================================================
-- 1. VEHICLES
-- =====================================================

CREATE TABLE IF NOT EXISTS vehicles (
    id VARCHAR(255) PRIMARY KEY,

    vehicle_number VARCHAR(255) NOT NULL UNIQUE,
    vehicle_name VARCHAR(255) NOT NULL,

    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,

    status VARCHAR(50) NOT NULL DEFAULT 'normal',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_vehicle_latitude
        CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),

    CONSTRAINT chk_vehicle_longitude
        CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

-- =====================================================
-- 2. GEOFENCES
-- =====================================================

CREATE TABLE IF NOT EXISTS geofences (
    id SERIAL PRIMARY KEY,

    name VARCHAR(255) NOT NULL,

    category VARCHAR(100) NOT NULL,

    polygon GEOMETRY(Polygon, 4326) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_geofence_category
        CHECK (
            category IN (
                'delivery_zone',
                'restricted_zone',
                'toll_zone',
                'customer_area'
            )
        )
);

-- =====================================================
-- 3. LOCATION HISTORY
-- =====================================================

CREATE TABLE IF NOT EXISTS location_history (
    id BIGSERIAL PRIMARY KEY,

    vehicle_id VARCHAR(255) NOT NULL
        REFERENCES vehicles(id) ON DELETE CASCADE,

    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,

    location GEOMETRY(Point, 4326) NOT NULL,

    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_location_latitude
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT chk_location_longitude
        CHECK (longitude BETWEEN -180 AND 180)
);

-- =====================================================
-- 4. VEHICLE GEOFENCE STATE
-- =====================================================

CREATE TABLE IF NOT EXISTS vehicle_geofence_state (
    id BIGSERIAL PRIMARY KEY,

    vehicle_id VARCHAR(255) NOT NULL
        REFERENCES vehicles(id) ON DELETE CASCADE,

    geofence_id INTEGER NOT NULL
        REFERENCES geofences(id) ON DELETE CASCADE,

    is_inside BOOLEAN NOT NULL DEFAULT FALSE,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_vehicle_geofence
        UNIQUE (vehicle_id, geofence_id)
);

-- =====================================================
-- 5. ALERT RULES
-- =====================================================

CREATE TABLE IF NOT EXISTS alert_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    geofence_id INTEGER NOT NULL
        REFERENCES geofences(id) ON DELETE CASCADE,

    vehicle_id VARCHAR(255)
        REFERENCES vehicles(id) ON DELETE CASCADE,

    event_type VARCHAR(10) NOT NULL
        CHECK (event_type IN ('ENTRY', 'EXIT', 'BOTH')),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- 6. ALERTS
-- =====================================================

CREATE TABLE IF NOT EXISTS alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    vehicle_id VARCHAR(255) NOT NULL
        REFERENCES vehicles(id) ON DELETE CASCADE,

    geofence_id INTEGER NOT NULL
        REFERENCES geofences(id) ON DELETE CASCADE,

    alert_rule_id UUID
        REFERENCES alert_rules(id) ON DELETE SET NULL,

    event_type VARCHAR(10) NOT NULL
        CHECK (event_type IN ('ENTRY', 'EXIT')),

    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_alert_latitude
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT chk_alert_longitude
        CHECK (longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS geofence_events (
    id BIGSERIAL PRIMARY KEY,

    vehicle_id VARCHAR(255) NOT NULL
        REFERENCES vehicles(id) ON DELETE CASCADE,

    geofence_id INTEGER NOT NULL
        REFERENCES geofences(id) ON DELETE CASCADE,

    event_type VARCHAR(10) NOT NULL
        CHECK (event_type IN ('ENTRY', 'EXIT')),

    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,

    occurred_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_geofence_events_vehicle_time
    ON geofence_events (vehicle_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_geofence_events_geofence_time
    ON geofence_events (geofence_id, occurred_at DESC);

-- =====================================================
-- 7. INDEXES
-- =====================================================

-- Spatial index for geofence containment queries
CREATE INDEX IF NOT EXISTS idx_geofences_polygon
    ON geofences USING GIST (polygon);

-- Spatial index for location queries
CREATE INDEX IF NOT EXISTS idx_location_history_location
    ON location_history USING GIST (location);

-- Vehicle location history
CREATE INDEX IF NOT EXISTS idx_location_history_vehicle_recorded
    ON location_history (vehicle_id, recorded_at DESC);

-- Alert history
CREATE INDEX IF NOT EXISTS idx_alerts_vehicle_created
    ON alerts (vehicle_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_alerts_geofence_created
    ON alerts (geofence_id, created_at DESC);

-- Alert rule lookup
CREATE INDEX IF NOT EXISTS idx_alert_rules_geofence_active
    ON alert_rules (geofence_id, is_active);

-- Vehicle geofence state lookup
CREATE INDEX IF NOT EXISTS idx_vehicle_geofence_state_geofence
    ON vehicle_geofence_state (geofence_id, is_inside);

