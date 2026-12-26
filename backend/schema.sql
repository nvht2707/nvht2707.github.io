-- TAI.WORLD & Tài Solar · Production Database Schema
-- Compatible with Cloudflare D1 (SQLite) and easily portable to PostgreSQL.

PRAGMA foreign_keys = ON;

-- 1. Recruiter & Collaboration Inquiries
CREATE TABLE IF NOT EXISTS contact_inquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
    email TEXT NOT NULL CHECK (length(email) BETWEEN 5 AND 254),
    organization TEXT DEFAULT '' CHECK (length(organization) <= 120),
    message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 10 AND 2000),
    source TEXT NOT NULL DEFAULT 'portfolio',
    ip_hash TEXT NOT NULL,
    telegram_delivered INTEGER NOT NULL DEFAULT 0 CHECK (telegram_delivered IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_inquiries_created ON contact_inquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inquiries_email ON contact_inquiries (email);

-- 2. Shareable Cloud Snapshots for Tài Solar Engineering Pro
CREATE TABLE IF NOT EXISTS solar_projects (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    kwp REAL NOT NULL CHECK (kwp > 0 AND kwp <= 10000),
    psh REAL NOT NULL CHECK (psh >= 1 AND psh <= 10),
    pr REAL NOT NULL CHECK (pr >= 30 AND pr <= 100),
    city TEXT DEFAULT '' CHECK (length(city) <= 80),
    payload_json TEXT NOT NULL CHECK (length(payload_json) <= 65536),
    views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_solar_projects_created ON solar_projects (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_solar_projects_expires ON solar_projects (expires_at);

-- 3. Privacy-Safe Daily Aggregate Telemetry (No PII)
CREATE TABLE IF NOT EXISTS telemetry_daily (
    event_type TEXT NOT NULL,
    bucket_date TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    PRIMARY KEY (event_type, bucket_date)
);
