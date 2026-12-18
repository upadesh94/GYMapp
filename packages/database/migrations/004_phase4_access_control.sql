-- Phase 4: Contactless Access Control & Check-Ins

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'check_in_method') THEN
    CREATE TYPE check_in_method AS ENUM ('qr', 'nfc', 'manual');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'check_in_status') THEN
    CREATE TYPE check_in_status AS ENUM ('granted', 'denied');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS check_ins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method check_in_method NOT NULL,
  status check_in_status NOT NULL,
  denial_reason TEXT,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_check_ins_tenant_location_time
  ON check_ins(tenant_id, location_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_check_ins_tenant_user_time
  ON check_ins(tenant_id, user_id, checked_in_at DESC);

-- Row-Level Security (RLS)
ALTER TABLE check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_ins FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS check_ins_isolation_policy ON check_ins;
CREATE POLICY check_ins_isolation_policy ON check_ins
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT ON check_ins TO gymapp_app;
