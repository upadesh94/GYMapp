-- Safe SECURITY DEFINER resolver for public login / onboarding by tenant slug
CREATE OR REPLACE FUNCTION resolve_tenant_by_slug(p_slug TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT,
  timezone TEXT,
  currency CHAR(3)
)
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.name, t.slug, t.timezone, t.currency
  FROM tenants t
  WHERE t.slug = lower(trim(p_slug))
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

REVOKE ALL ON FUNCTION resolve_tenant_by_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_tenant_by_slug(TEXT) TO gymapp_app;
