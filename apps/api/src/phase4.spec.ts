import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { Pool } from 'pg';
import { AccessService } from './access/access.service';
import { TurnstileAdapterService } from './access/turnstile-adapter.service';
import { WalletPassService } from './access/wallet-pass.service';
import { AuditService } from './audit/audit.service';
import { AuthenticatedUser } from './common/auth.types';
import { DatabaseService } from './database/database.service';
import { RedisService } from './redis/redis.service';

describe('Phase 4: Contactless Access Control, Offline Pass & <150ms p99', () => {
  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const db = new DatabaseService();
  const redis = new RedisService();
  const audit = new AuditService(db);
  const turnstile = new TurnstileAdapterService();
  const wallet = new WalletPassService();
  const access = new AccessService(db, redis, audit, turnstile, wallet);

  const tenantId = crypto.randomUUID();
  const allowedLocationId = crypto.randomUUID();
  const restrictedLocationId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const staffId = crypto.randomUUID();

  const member: AuthenticatedUser = {
    userId: memberId,
    tenantId,
    role: 'member',
    email: 'member@delta.test',
  };
  const staff: AuthenticatedUser = {
    userId: staffId,
    tenantId,
    role: 'staff',
    email: 'staff@delta.test',
  };

  before(async () => {
    await adminPool.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, 'Delta Gym', $2)`,
      [tenantId, `delta-p4-${tenantId.slice(0, 8)}`],
    );
    await adminPool.query(
      `INSERT INTO locations (id, tenant_id, name, address, capacity_limit)
       VALUES ($1, $3, 'Main Club', '100 Fit Ave', 200),
              ($2, $3, 'VIP Annex', '200 Fit Ave', 50)`,
      [allowedLocationId, restrictedLocationId, tenantId],
    );
    await adminPool.query(
      `INSERT INTO users (id, tenant_id, email, password_hash, role)
       VALUES ($1, $3, 'member@delta.test', 'hash', 'member'),
              ($2, $3, 'staff@delta.test', 'hash', 'staff')`,
      [memberId, staffId, tenantId],
    );
    await adminPool.query(
      `INSERT INTO membership_plans (id, tenant_id, name, billing_cycle, price_cents, access_rules)
       VALUES ($1, $2, 'Main Club Only', 'monthly', 7900, $3::jsonb)`,
      [
        planId,
        tenantId,
        JSON.stringify({ allowedLocationIds: [allowedLocationId] }),
      ],
    );
    await adminPool.query(
      `INSERT INTO subscriptions (
         tenant_id, user_id, plan_id, status, current_period_start, current_period_end
       )
       VALUES ($1, $2, $3, 'active', now(), now() + interval '30 days')`,
      [tenantId, memberId, planId],
    );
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

  it('generates 30s QR + 12h offline pass + wallet payloads and verifies access', async () => {
    const pass = await access.generatePass(member);
    assert.equal(pass.expiresInSeconds, 30);
    assert.equal(pass.offlineExpiresInSeconds, 12 * 3600);
    assert.equal(pass.wallet.appleWallet.organizationName, 'GymApp');
    assert.equal(pass.wallet.googleWallet.typ, 'savetowallet');

    // Valid pass at allowed location -> granted + turnstile unlock dispatched
    const granted = await access.verifyPass({
      token: pass.qrToken,
      locationId: allowedLocationId,
      method: 'qr',
      vendor: 'kisi',
      turnstileId: 'gate-1',
    });
    assert.equal(granted.status, 'granted');
    assert.equal(granted.dispatchedUnlock, true);

    // Offline pass also verifies
    const offlineGranted = await access.verifyPass({
      token: pass.offlineToken,
      locationId: allowedLocationId,
      method: 'nfc',
    });
    assert.equal(offlineGranted.status, 'granted');

    // Restricted location -> denied
    const wrongLocation = await access.verifyPass({
      token: pass.qrToken,
      locationId: restrictedLocationId,
      method: 'qr',
    });
    assert.equal(wrongLocation.status, 'denied');
    assert.equal(wrongLocation.denialReason, 'location_not_allowed');

    // Tampered signature -> denied
    const tampered = await access.verifyPass({
      token: pass.qrToken.slice(0, -4) + '0000',
      locationId: allowedLocationId,
      method: 'qr',
    });
    assert.equal(tampered.status, 'denied');
    assert.equal(tampered.denialReason, 'invalid_signature');
  });

  it('supports staff manual check-in override with audit log', async () => {
    const res = await access.manualCheckIn(
      staff,
      allowedLocationId,
      memberId,
      'Member forgot phone',
    );
    assert.equal(res.status, 'granted');
    assert.equal(res.method, 'manual');
  });

  it('verifies passes under <150ms p99 latency on Redis-cached hot path', async () => {
    const pass = await access.generatePass(member);
    // Warm the Redis subscription cache
    await access.verifyPass({
      token: pass.qrToken,
      locationId: allowedLocationId,
      method: 'qr',
    });

    const latenciesMs: number[] = [];
    for (let i = 0; i < 50; i++) {
      const start = performance.now();
      const res = await access.verifyPass({
        token: pass.qrToken,
        locationId: allowedLocationId,
        method: 'qr',
      });
      latenciesMs.push(performance.now() - start);
      assert.equal(res.status, 'granted');
    }

    latenciesMs.sort((a, b) => a - b);
    const p99 = latenciesMs[Math.floor(latenciesMs.length * 0.99)];
    assert.ok(p99 < 150, `Expected p99 < 150ms, got ${p99.toFixed(2)}ms`);
  });
});
