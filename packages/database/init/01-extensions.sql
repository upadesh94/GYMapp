-- Enable required extensions for multi-tenancy, UUIDs, encryption, and geospatial queries
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Dedicated non-superuser application role so PostgreSQL Row-Level Security (RLS)
-- is strictly enforced (superusers bypass RLS by default).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'gymapp_app') THEN
    CREATE ROLE gymapp_app WITH LOGIN PASSWORD 'gymapp_app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE gymapp TO gymapp_app;
GRANT USAGE ON SCHEMA public TO gymapp_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gymapp_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO gymapp_app;
