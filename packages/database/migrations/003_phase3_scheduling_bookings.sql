-- Phase 3: Class Schedules, 1:1 PT Sessions, Bookings & Waitlists

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'session_type') THEN
    CREATE TYPE session_type AS ENUM ('group_class', 'pt_session');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'booking_status') THEN
    CREATE TYPE booking_status AS ENUM (
      'confirmed',
      'waitlisted',
      'canceled',
      'attended',
      'no_show'
    );
  END IF;
END
$$;

-- 1. Class Schedules (group classes & 1:1 PT sessions)
CREATE TABLE IF NOT EXISTS class_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  trainer_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  session_type session_type NOT NULL DEFAULT 'group_class',
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  max_capacity INTEGER NOT NULL CHECK (max_capacity > 0),
  waitlist_capacity INTEGER NOT NULL DEFAULT 0 CHECK (waitlist_capacity >= 0),
  recurrence_rule TEXT,
  cancellation_window_minutes INTEGER NOT NULL DEFAULT 120 CHECK (cancellation_window_minutes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_class_schedules_location_time
  ON class_schedules(tenant_id, location_id, start_time, end_time);

-- 2. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL REFERENCES class_schedules(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status booking_status NOT NULL,
  waitlist_position INTEGER,
  booked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  canceled_at TIMESTAMPTZ,
  UNIQUE (schedule_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_bookings_schedule_status
  ON bookings(tenant_id, schedule_id, status, waitlist_position, booked_at);

-- 3. Row-Level Security (RLS)
ALTER TABLE class_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS class_schedules_isolation_policy ON class_schedules;
CREATE POLICY class_schedules_isolation_policy ON class_schedules
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bookings_isolation_policy ON bookings;
CREATE POLICY bookings_isolation_policy ON bookings
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON class_schedules, bookings TO gymapp_app;
