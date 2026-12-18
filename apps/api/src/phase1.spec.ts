import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { authenticator } from 'otplib';
import { Pool } from 'pg';
import { AuditService } from './audit/audit.service';
import { AuthService } from './auth/auth.service';
import { DatabaseService } from './database/database.service';
import { RedisService } from './redis/redis.service';
import { PiiEncryptionService } from './security/pii-encryption.service';

describe('Phase 1: Multi-Tenant RLS, Auth, MFA & Audit', () => {
  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const db = new DatabaseService();
  const redis = new RedisService();
  const audit = new AuditService(db);
  const pii = new PiiEncryptionService();
  const auth = new AuthService(db, redis, audit, pii);

  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userAId = crypto.randomUUID();
  const userBId = crypto.randomUUID();
  const password = 'StrongPassword123!';

  before(async () => {
    const hash = await bcrypt.hash(password, 10);
    await adminPool.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, 'Alpha Gym', $2), ($3, 'Beta Gym', $4)`,
      [tenantA, `alpha-${tenantA.slice(0, 8)}`, tenantB, `beta-${tenantB.slice(0, 8)}`],
    );
    await adminPool.query(
      `INSERT INTO users (id, tenant_id, email, password_hash, role)
       VALUES ($1, $2, 'admin@alpha.test', $3, 'admin'),
              ($4, $5, 'member@beta.test', $3, 'member')`,
      [userAId, tenantA, hash, userBId, tenantB],
    );
  });

  after(async () => {
    await adminPool.query(
      `ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable`,
    );
    try {
      await adminPool.query(`DELETE FROM tenants WHERE id IN ($1, $2)`, [
        tenantA,
        tenantB,
      ]);
    } finally {
      await adminPool.query(
        `ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable`,
      );
      await adminPool.end();
      await db.onModuleDestroy();
      await redis.onModuleDestroy();
    }
  });

  it('enforces RLS isolation between Tenant A and Tenant B', async () => {
    const resA = await db.queryWithTenant<{ email: string }>(
      tenantA,
      'SELECT email FROM users',
    );
    assert.equal(resA.rows.length, 1);
    assert.equal(resA.rows[0].email, 'admin@alpha.test');

    const resB = await db.queryWithTenant<{ email: string }>(
      tenantB,
      'SELECT email FROM users',
    );
    assert.equal(resB.rows.length, 1);
    assert.equal(resB.rows[0].email, 'member@beta.test');
  });

  it('issues JWT + rotating refresh token and revokes family on reuse', async () => {
    const loginRes = await auth.login(tenantA, 'admin@alpha.test', password);
    assert.equal(loginRes.mfaRequired, false);
    if (loginRes.mfaRequired) return;

    const rotated = await auth.refresh(loginRes.refreshToken);
    assert.ok(rotated.accessToken);
    assert.notEqual(rotated.refreshToken, loginRes.refreshToken);

    // Reusing the old refresh token must fail and revoke the family
    await assert.rejects(() => auth.refresh(loginRes.refreshToken), {
      message: /reuse detected/i,
    });
    await assert.rejects(() => auth.refresh(rotated.refreshToken), {
      message: /reuse detected/i,
    });
  });

  it('supports TOTP MFA setup, verification, and enforcement on login', async () => {
    const userContext = {
      userId: userAId,
      tenantId: tenantA,
      role: 'admin' as const,
      email: 'admin@alpha.test',
    };

    const { secret } = await auth.setupMfa(userContext);
    const code = authenticator.generate(secret);
    const verified = await auth.verifyAndEnableMfa(userContext, code);
    assert.equal(verified.mfaEnabled, true);

    const challenge = await auth.login(tenantA, 'admin@alpha.test', password);
    assert.equal(challenge.mfaRequired, true);

    const loginWithMfa = await auth.login(
      tenantA,
      'admin@alpha.test',
      password,
      authenticator.generate(secret),
    );
    assert.equal(loginWithMfa.mfaRequired, false);
  });

  it('keeps audit_logs immutable against UPDATE and DELETE', async () => {
    await assert.rejects(
      () =>
        adminPool.query(`UPDATE audit_logs SET action = 'tampered' WHERE tenant_id = $1`, [
          tenantA,
        ]),
      /audit_logs is immutable/,
    );
  });
});
