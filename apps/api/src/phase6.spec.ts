import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { Pool } from 'pg';
import { AnalyticsService } from './analytics/analytics.service';
import { AuditService } from './audit/audit.service';
import { AuthenticatedUser } from './common/auth.types';
import { PrivacyService } from './compliance/privacy.service';
import { DatabaseService } from './database/database.service';
import { NotificationService } from './notifications/notification.service';
import { PiiEncryptionService } from './security/pii-encryption.service';

describe('Phase 6: PII Encryption, Notifications, GDPR/CCPA & Analytics', () => {
  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const db = new DatabaseService();
  const audit = new AuditService(db);
  const pii = new PiiEncryptionService();
  const notifications = new NotificationService(db);
  const privacy = new PrivacyService(db, pii, audit);
  const analytics = new AnalyticsService(db);

  const tenantId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const planId = crypto.randomUUID();

  const member: AuthenticatedUser = {
    userId,
    tenantId,
    role: 'member',
    email: 'member@omega.test',
  };

  before(async () => {
    const encryptedParq = pii.encryptJson({
      signedWaiver: true,
      conditions: ['none'],
    });

    await adminPool.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, 'Omega Gym', $2)`,
      [tenantId, `omega-p6-${tenantId.slice(0, 8)}`],
    );
    await adminPool.query(
      `INSERT INTO users (id, tenant_id, email, phone, password_hash, role, parq_responses_encrypted)
       VALUES ($1, $2, 'member@omega.test', '+15550001234', 'hash', 'member', $3)`,
      [userId, tenantId, encryptedParq],
    );
    await adminPool.query(
      `INSERT INTO membership_plans (id, tenant_id, name, billing_cycle, price_cents)
       VALUES ($1, $2, 'Gold', 'monthly', 12900)`,
      [planId, tenantId],
    );
    const subRes = await adminPool.query<{ id: string }>(
      `INSERT INTO subscriptions (tenant_id, user_id, plan_id, status, current_period_start, current_period_end)
       VALUES ($1, $2, $3, 'active', now(), now() + interval '30 days')
       RETURNING id`,
      [tenantId, userId, planId],
    );
    await adminPool.query(
      `INSERT INTO transactions (tenant_id, user_id, subscription_id, amount_cents, status, gateway_tx_id)
       VALUES ($1, $2, $3, 12900, 'succeeded', $4)`,
      [tenantId, userId, subRes.rows[0].id, `tx_p6_${crypto.randomUUID()}`],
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
      await notifications.onModuleDestroy();
      await db.onModuleDestroy();
    }
  });

  it('encrypts and decrypts PII with AES-256-GCM and rejects tampered ciphertext', () => {
    const cipher = pii.encryptJson({ emergencyContact: 'Jane Doe' });
    const plain = pii.decryptJson<{ emergencyContact: string }>(cipher);
    assert.equal(plain.emergencyContact, 'Jane Doe');

    const tampered = cipher.slice(0, -2) + 'xx';
    assert.throws(() => pii.decryptJson(tampered));
  });

  it('queues notifications across push, sms, and email', async () => {
    const push = await notifications.dispatch({
      tenantId,
      userId,
      channel: 'push',
      templateKey: 'waitlist_promoted',
    });
    const sms = await notifications.dispatch({
      tenantId,
      userId,
      channel: 'sms',
      templateKey: 'class_reminder',
    });
    const email = await notifications.dispatch({
      tenantId,
      userId,
      channel: 'email',
      templateKey: 'invoice_receipt',
    });

    assert.ok(push.logId);
    assert.ok(sms.logId);
    assert.ok(email.logId);
  });

  it('returns operational analytics overview scoped to tenant', async () => {
    const overview = await analytics.getOverview(tenantId);
    assert.equal(overview.activeSubscriptions, 1);
    assert.equal(overview.totalRevenueCents, 12900);
  });

  it('exports GDPR/CCPA data and anonymizes PII on erasure while preserving transactions', async () => {
    const exported = await privacy.exportUserData(member);
    assert.equal(exported.profile?.email, 'member@omega.test');
    assert.deepEqual(exported.profile?.parqResponses, {
      signedWaiver: true,
      conditions: ['none'],
    });
    assert.equal(exported.transactions.length, 1);

    const erased = await privacy.eraseUserData(member);
    assert.equal(erased.erased, true);

    const postErase = await privacy.exportUserData(member);
    assert.equal(postErase.profile?.status, 'deleted');
    assert.equal(postErase.profile?.phone, null);
    assert.equal(postErase.profile?.parqResponses, null);
    assert.equal(postErase.transactions.length, 1);
  });
});
