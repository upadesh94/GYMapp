import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { Pool } from 'pg';
import { AuthenticatedUser } from './common/auth.types';
import { DatabaseService } from './database/database.service';
import { RedisService } from './redis/redis.service';
import { SchedulingService } from './scheduling/scheduling.service';

describe('Phase 3: Scheduling, Concurrency Locks, Waitlist & PostGIS', () => {
  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const db = new DatabaseService();
  const redis = new RedisService();
  const scheduling = new SchedulingService(db, redis);

  const tenantId = crypto.randomUUID();
  const locationId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const scheduleId = crypto.randomUUID();
  const users: AuthenticatedUser[] = [];

  before(async () => {
    await adminPool.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, 'Gamma Gym', $2)`,
      [tenantId, `gamma-p3-${tenantId.slice(0, 8)}`],
    );

    await adminPool.query(
      `INSERT INTO locations (id, tenant_id, name, address, geo_point, capacity_limit)
       VALUES ($1, $2, 'Downtown Branch', '100 Main St', ST_SetSRID(ST_MakePoint(-73.9857, 40.7484), 4326)::geography, 100)`,
      [locationId, tenantId],
    );

    await adminPool.query(
      `INSERT INTO membership_plans (id, tenant_id, name, billing_cycle, price_cents, class_credits)
       VALUES ($1, $2, 'Unlimited', 'monthly', 15000, NULL)`,
      [planId, tenantId],
    );

    const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const endTime = new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();
    await adminPool.query(
      `INSERT INTO class_schedules (
         id, tenant_id, location_id, title, session_type,
         start_time, end_time, max_capacity, waitlist_capacity, cancellation_window_minutes
       )
       VALUES ($1, $2, $3, 'HIIT Blast', 'group_class', $4, $5, 1, 2, 120)`,
      [scheduleId, tenantId, locationId, startTime, endTime],
    );

    // Create 25 active members with active subscriptions
    for (let i = 0; i < 25; i++) {
      const uid = crypto.randomUUID();
      const email = `member${i}@gamma.test`;
      users.push({ userId: uid, tenantId, role: 'member', email });

      await adminPool.query(
        `INSERT INTO users (id, tenant_id, email, password_hash, role)
         VALUES ($1, $2, $3, 'hash', 'member')`,
        [uid, tenantId, email],
      );
      await adminPool.query(
        `INSERT INTO subscriptions (
           tenant_id, user_id, plan_id, status, current_period_start, current_period_end
         )
         VALUES ($1, $2, $3, 'active', now(), now() + interval '30 days')`,
        [tenantId, uid, planId],
      );
    }
  });

  after(async () => {
    await adminPool.query(
      `ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable`,
    );
    try {
      await adminPool.query(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
    } finally {
      await adminPool.query(
        `ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable`,
      );
      await adminPool.end();
      await db.onModuleDestroy();
      await redis.onModuleDestroy();
    }
  });

  it('finds nearby branches using PostGIS ST_DWithin', async () => {
    const nearby = await scheduling.findNearbyLocations(
      tenantId,
      40.7484,
      -73.9857,
      5000,
    );
    assert.equal(nearby.length, 1);
    assert.equal(nearby[0].name, 'Downtown Branch');
  });

  it('prevents double-booking under 25 concurrent requests and enforces waitlist', async () => {
    const results = await Promise.allSettled(
      users.map((u) => scheduling.bookClass(u, scheduleId)),
    );

    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof scheduling.bookClass>>> =>
        r.status === 'fulfilled',
    );
    const rejected = results.filter((r) => r.status === 'rejected');

    const confirmed = fulfilled.filter((r) => r.value.status === 'confirmed');
    const waitlisted = fulfilled.filter((r) => r.value.status === 'waitlisted');

    assert.equal(confirmed.length, 1);
    assert.equal(waitlisted.length, 2);
    assert.equal(rejected.length, 22);

    // Verify iCal export for the confirmed booking
    const confirmedUser = users.find((u) => u.userId === confirmed[0].value.user_id)!;
    const ical = await scheduling.getBookingIcal(confirmedUser, confirmed[0].value.id);
    assert.match(ical, /BEGIN:VCALENDAR/);
    assert.match(ical, /SUMMARY:HIIT Blast/);

    // Cancel confirmed booking and verify #1 waitlisted user is auto-promoted
    const cancelRes = await scheduling.cancelBooking(
      confirmedUser,
      confirmed[0].value.id,
    );
    assert.equal(cancelRes.canceled.status, 'canceled');
    assert.ok(cancelRes.promotedBookingId);

    const classes = await scheduling.listLocationClasses(
      tenantId,
      locationId,
      new Date(Date.now() - 60_000).toISOString(),
      new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    );
    assert.equal(classes[0].confirmed_count, 1);
    assert.equal(classes[0].waitlisted_count, 1);
    assert.equal(classes[0].available_spots, 0);
  });
});
