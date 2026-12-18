-- Idempotent Demo Tenant Seed (IronPeak Fitness)
-- Password for all demo accounts: DemoPass123!

DO $$
DECLARE
  v_tenant_id UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_loc_downtown UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  v_loc_uptown UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_admin_id UUID := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  v_staff_id UUID := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  v_trainer_id UUID := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
  v_member_id UUID := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4';
  v_plan_pro UUID := 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
  v_plan_annual UUID := 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
  v_plan_pack UUID := 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3';
  v_sub_member UUID := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
  v_class_hiit UUID := 'ffffffff-ffff-4fff-8fff-fffffffffff1';
  v_class_yoga UUID := 'ffffffff-ffff-4fff-8fff-fffffffffff2';
  v_class_pt UUID := 'ffffffff-ffff-4fff-8fff-fffffffffff3';
  v_pw_hash TEXT := crypt('DemoPass123!', gen_salt('bf', 10));
BEGIN
  INSERT INTO tenants (id, name, slug, timezone, currency, settings)
  VALUES (
    v_tenant_id,
    'IronPeak Fitness',
    'iron-peak',
    'America/New_York',
    'USD',
    '{"brandColor": "#4f46e5"}'::jsonb
  )
  ON CONFLICT (slug) DO NOTHING;

  INSERT INTO locations (id, tenant_id, name, address, geo_point, capacity_limit)
  VALUES
    (v_loc_downtown, v_tenant_id, 'IronPeak Downtown', '120 Broadway, New York, NY', ST_SetSRID(ST_MakePoint(-74.0102, 40.7081), 4326)::geography, 180),
    (v_loc_uptown, v_tenant_id, 'IronPeak Uptown', '850 Lexington Ave, New York, NY', ST_SetSRID(ST_MakePoint(-73.9654, 40.7651), 4326)::geography, 140)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO users (id, tenant_id, email, phone, password_hash, role, status)
  VALUES
    (v_admin_id, v_tenant_id, 'admin@ironpeak.fit', '+15550100001', v_pw_hash, 'admin', 'active'),
    (v_staff_id, v_tenant_id, 'staff@ironpeak.fit', '+15550100002', v_pw_hash, 'staff', 'active'),
    (v_trainer_id, v_tenant_id, 'trainer@ironpeak.fit', '+15550100003', v_pw_hash, 'trainer', 'active'),
    (v_member_id, v_tenant_id, 'member@ironpeak.fit', '+15550100004', v_pw_hash, 'member', 'active')
  ON CONFLICT (tenant_id, email) DO NOTHING;

  INSERT INTO membership_plans (id, tenant_id, name, billing_cycle, price_cents, class_credits, access_rules, is_active)
  VALUES
    (v_plan_pro, v_tenant_id, 'All-Access Monthly', 'monthly', 9900, NULL, '{}'::jsonb, true),
    (v_plan_annual, v_tenant_id, 'All-Access Annual', 'annual', 99000, NULL, '{}'::jsonb, true),
    (v_plan_pack, v_tenant_id, '10-Class Studio Pack', 'drop_in', 22000, 10, '{}'::jsonb, true)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO subscriptions (id, tenant_id, user_id, plan_id, status, current_period_start, current_period_end, remaining_credits, provider_sub_id)
  VALUES (
    v_sub_member,
    v_tenant_id,
    v_member_id,
    v_plan_pro,
    'active',
    now(),
    now() + interval '30 days',
    NULL,
    'sub_demo_ironpeak_member'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO transactions (tenant_id, user_id, subscription_id, amount_cents, status, gateway_tx_id)
  VALUES (v_tenant_id, v_member_id, v_sub_member, 9900, 'succeeded', 'tx_demo_ironpeak_001')
  ON CONFLICT (tenant_id, gateway_tx_id) DO NOTHING;

  INSERT INTO class_schedules (
    id, tenant_id, location_id, trainer_id, title, session_type,
    start_time, end_time, max_capacity, waitlist_capacity, cancellation_window_minutes
  )
  VALUES
    (
      v_class_hiit, v_tenant_id, v_loc_downtown, v_trainer_id,
      'Metabolic HIIT', 'group_class',
      now() + interval '4 hours', now() + interval '5 hours',
      16, 4, 120
    ),
    (
      v_class_yoga, v_tenant_id, v_loc_downtown, v_trainer_id,
      'Mobility & Recovery Flow', 'group_class',
      now() + interval '1 day', now() + interval '1 day 1 hour',
      20, 5, 120
    ),
    (
      v_class_pt, v_tenant_id, v_loc_uptown, v_trainer_id,
      '1:1 Strength Assessment', 'pt_session',
      now() + interval '2 days', now() + interval '2 days 1 hour',
      1, 0, 240
    )
  ON CONFLICT (id) DO NOTHING;
END
$$;
