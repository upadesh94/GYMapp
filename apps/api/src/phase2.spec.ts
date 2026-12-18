import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { Pool } from 'pg';
import { AuditService } from './audit/audit.service';
import { BillingService } from './billing/billing.service';
import { DunningService } from './billing/dunning.service';
import { PaymentGatewayService } from './billing/payment-gateway.service';
import { WebhooksService } from './billing/webhooks.service';
import { AuthenticatedUser } from './common/auth.types';
import { DatabaseService } from './database/database.service';

describe('Phase 2: Memberships, Idempotent Billing, Freeze & Webhooks', () => {
  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const db = new DatabaseService();
  const audit = new AuditService(db);
  const gateway = new PaymentGatewayService();
  const billing = new BillingService(db, gateway, audit);
  const dunning = new DunningService();
  const webhooks = new WebhooksService(db, dunning);

  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userAId = crypto.randomUUID();
  const planAId = crypto.randomUUID();

  const userA: AuthenticatedUser = {
    userId: userAId,
    tenantId: tenantA,
    role: 'member',
    email: 'member@alpha.test',
  };

  before(async () => {
    await adminPool.query(
      `INSERT INTO tenants (id, name, slug) VALUES ($1, 'Alpha Gym', $2), ($3, 'Beta Gym', $4)`,
      [
        tenantA,
        `alpha-p2-${tenantA.slice(0, 8)}`,
        tenantB,
        `beta-p2-${tenantB.slice(0, 8)}`,
      ],
    );
    await adminPool.query(
      `INSERT INTO users (id, tenant_id, email, password_hash, role)
       VALUES ($1, $2, 'member@alpha.test', 'hash', 'member')`,
      [userAId, tenantA],
    );
    await adminPool.query(
      `INSERT INTO membership_plans (id, tenant_id, name, billing_cycle, price_cents, class_credits)
       VALUES ($1, $2, 'Pro Monthly', 'monthly', 9900, 12)`,
      [planAId, tenantA],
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
      await dunning.onModuleDestroy();
      await db.onModuleDestroy();
    }
  });

  it('lists active plans scoped to tenant via RLS', async () => {
    const plansA = await billing.listActivePlans(tenantA);
    assert.equal(plansA.length, 1);
    assert.equal(plansA[0].name, 'Pro Monthly');

    const plansB = await billing.listActivePlans(tenantB);
    assert.equal(plansB.length, 0);
  });

  it('creates subscription idempotently and rejects non-tokenized payment methods', async () => {
    await assert.rejects(
      () => billing.createSubscription(userA, planAId, '4242424242424242', 'idem-bad-1'),
      /tokenized payment method/i,
    );

    const idemKey = `idem-${crypto.randomUUID()}`;
    const sub1 = await billing.createSubscription(userA, planAId, 'tok_visa_test', idemKey);
    const sub2 = await billing.createSubscription(userA, planAId, 'tok_visa_test', idemKey);

    assert.equal(sub1.id, sub2.id);
    assert.equal(sub1.remaining_credits, 12);

    const txCount = await adminPool.query<{ count: string }>(
      `SELECT count(*) FROM transactions WHERE subscription_id = $1`,
      [sub1.id],
    );
    assert.equal(Number(txCount.rows[0].count), 1);
  });

  it('freezes subscription and processes idempotent payment webhooks', async () => {
    const idemKey = `idem-freeze-${crypto.randomUUID()}`;
    const sub = await billing.createSubscription(userA, planAId, 'tok_visa_test', idemKey);

    const frozen = await billing.freezeSubscription(
      userA,
      sub.id,
      '2027-01-01T00:00:00.000Z',
      '2027-01-15T00:00:00.000Z',
    );
    assert.equal(frozen.status, 'frozen');

    const failEventId = `evt_fail_${crypto.randomUUID()}`;
    const failRes = await webhooks.handleBillingEvent({
      eventId: failEventId,
      tenantId: tenantA,
      type: 'invoice.payment_failed',
      data: {
        providerSubId: sub.provider_sub_id!,
        gatewayTxId: `tx_fail_${crypto.randomUUID()}`,
        amountCents: 9900,
      },
    });
    assert.equal(failRes.deduplicated, false);
    assert.equal(failRes.status, 'past_due');

    // Replaying the same webhook event must deduplicate
    const replayRes = await webhooks.handleBillingEvent({
      eventId: failEventId,
      tenantId: tenantA,
      type: 'invoice.payment_failed',
      data: {
        providerSubId: sub.provider_sub_id!,
        gatewayTxId: `tx_fail_dup_${crypto.randomUUID()}`,
        amountCents: 9900,
      },
    });
    assert.equal(replayRes.deduplicated, true);

    // Subsequent invoice.paid restores active status
    const paidRes = await webhooks.handleBillingEvent({
      eventId: `evt_paid_${crypto.randomUUID()}`,
      tenantId: tenantA,
      type: 'invoice.paid',
      data: {
        providerSubId: sub.provider_sub_id!,
        gatewayTxId: `tx_paid_${crypto.randomUUID()}`,
        amountCents: 9900,
      },
    });
    assert.equal(paidRes.deduplicated, false);
    assert.equal(paidRes.status, 'active');
  });
});
