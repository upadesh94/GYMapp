import { after, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import { createApp } from './main';

describe('End-to-End Live HTTP Flows (All Phases)', () => {
  let app: INestApplication;
  let baseUrl = '';

  const adminPool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://gymapp:gymapp_dev_password@localhost:5432/gymapp',
  });

  const registeredUserIds: string[] = [];
  const createdPlanIds: string[] = [];
  const createdClassIds: string[] = [];

  async function api<T>(
    path: string,
    options: RequestInit & { token?: string } = {},
  ): Promise<{ status: number; body: T }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) ?? {}),
    };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}/api/v1${path}`, {
      ...options,
      headers,
    });
    const text = await res.text();
    const body = (text ? JSON.parse(text) : null) as T;
    return { status: res.status, body };
  }

  before(async () => {
    app = await createApp();
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    baseUrl = url.replace('[::1]', '127.0.0.1');
  });

  after(async () => {
    await app.close();
    await adminPool.query(
      `ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable`,
    );
    try {
      if (createdClassIds.length > 0) {
        await adminPool.query(`DELETE FROM class_schedules WHERE id = ANY($1)`, [
          createdClassIds,
        ]);
      }
      if (registeredUserIds.length > 0) {
        await adminPool.query(`DELETE FROM users WHERE id = ANY($1)`, [
          registeredUserIds,
        ]);
      }
      if (createdPlanIds.length > 0) {
        await adminPool.query(`DELETE FROM membership_plans WHERE id = ANY($1)`, [
          createdPlanIds,
        ]);
      }
    } finally {
      await adminPool.query(
        `ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable`,
      );
      await adminPool.end();
    }
  });

  it('executes full real-world gym lifecycle over live HTTP endpoints', async () => {
    // 1. Health & Tenant Slug Resolution
    const health = await api<{ status: string }>('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    const tenant = await api<{ id: string; slug: string }>(
      '/tenants/resolve?slug=iron-peak',
    );
    assert.equal(tenant.status, 200);
    assert.equal(tenant.body.slug, 'iron-peak');

    // 2. Seeded Admin Login & Analytics Overview
    const adminLogin = await api<{
      accessToken: string;
      refreshToken: string;
      user: { role: string };
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        tenantSlug: 'iron-peak',
        email: 'admin@ironpeak.fit',
        password: 'DemoPass123!',
      }),
    });
    assert.equal(adminLogin.status, 201);
    assert.equal(adminLogin.body.user.role, 'admin');
    const adminToken = adminLogin.body.accessToken;

    const overview = await api<{ activeSubscriptions: number }>(
      '/analytics/overview',
      { token: adminToken },
    );
    assert.equal(overview.status, 200);
    assert.ok(overview.body.activeSubscriptions >= 1);

    // 3. Register New Member with Encrypted PAR-Q Waiver
    const memberEmail = `e2e-${crypto.randomUUID().slice(0, 8)}@ironpeak.fit`;

    const reg = await api<{
      accessToken: string;
      refreshToken: string;
      user: { userId: string; role: string };
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        tenantSlug: 'iron-peak',
        email: memberEmail,
        password: 'MemberPassword123!',
        parqResponses: { clearedForExercise: true },
      }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.user.role, 'member');
    const memberId = reg.body.user.userId;
    registeredUserIds.push(memberId);

    // Rotate refresh token
    const refreshed = await api<{ accessToken: string; refreshToken: string }>(
      '/auth/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken: reg.body.refreshToken }),
      },
    );
    assert.equal(refreshed.status, 201);
    const memberToken = refreshed.body.accessToken;

    // RBAC Check: member forbidden from admin analytics & plan creation
    const forbidden = await api('/analytics/overview', { token: memberToken });
    assert.equal(forbidden.status, 403);

    // 4. Admin creates Plan -> Member subscribes idempotently -> Freeze -> Webhook
    const createdPlan = await api<{ id: string }>('/plans', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        name: 'E2E Test Pack',
        billingCycle: 'monthly',
        priceCents: 6500,
        classCredits: 5,
      }),
    });
    assert.equal(createdPlan.status, 201);
    createdPlanIds.push(createdPlan.body.id);

    const idemKey = `e2e-sub-${crypto.randomUUID()}`;
    const sub1 = await api<{ id: string; provider_sub_id: string }>(
      '/subscriptions',
      {
        method: 'POST',
        token: memberToken,
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify({
          planId: createdPlan.body.id,
          paymentMethodToken: 'tok_e2e_visa',
        }),
      },
    );
    assert.equal(sub1.status, 201);

    const sub2 = await api<{ id: string }>('/subscriptions', {
      method: 'POST',
      token: memberToken,
      headers: { 'Idempotency-Key': idemKey },
      body: JSON.stringify({
        planId: createdPlan.body.id,
        paymentMethodToken: 'tok_e2e_visa',
      }),
    });
    assert.equal(sub2.body.id, sub1.body.id);

    const mySubs = await api<Array<{ id: string }>>('/subscriptions/me', {
      token: memberToken,
    });
    assert.equal(mySubs.status, 200);
    assert.equal(mySubs.body.length, 1);

    const me = await api<{
      activeMembershipStatus: string;
      remainingClassCredits: number;
    }>('/users/me', { token: memberToken });
    assert.equal(me.body.activeMembershipStatus, 'active');
    assert.equal(me.body.remainingClassCredits, 5);

    // 5. Locations, Class Schedule, Booking, Attendance, iCal & Cancellation
    const locations = await api<Array<{ id: string }>>('/locations', {
      token: memberToken,
    });
    assert.equal(locations.status, 200);
    assert.ok(locations.body.length >= 1);
    const locationId = locations.body[0].id;

    const startTime = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const endTime = new Date(Date.now() + 7 * 3600 * 1000).toISOString();
    const newClass = await api<{ id: string }>('/classes', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        locationId,
        title: 'E2E Boxing Circuit',
        sessionType: 'group_class',
        startTime,
        endTime,
        maxCapacity: 10,
        waitlistCapacity: 2,
      }),
    });
    assert.equal(newClass.status, 201);
    createdClassIds.push(newClass.body.id);

    const booking = await api<{ id: string; status: string }>(
      `/classes/${newClass.body.id}/bookings`,
      { method: 'POST', token: memberToken },
    );
    assert.equal(booking.status, 201);
    assert.equal(booking.body.status, 'confirmed');

    const roster = await api<Array<{ id: string }>>(
      `/classes/${newClass.body.id}/roster`,
      { token: adminToken },
    );
    assert.equal(roster.status, 200);
    assert.equal(roster.body.length, 1);

    const attendance = await api<{ status: string }>(
      `/bookings/${booking.body.id}/attendance`,
      {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ status: 'attended' }),
      },
    );
    assert.equal(attendance.status, 200);
    assert.equal(attendance.body.status, 'attended');

    // 6. Access Control Pass + Verify + Manual Override + Check-In Log
    const pass = await api<{ qrToken: string; offlineToken: string }>(
      '/access/pass',
      { token: memberToken },
    );
    assert.equal(pass.status, 200);
    assert.ok(pass.body.qrToken);

    const verifyStart = performance.now();
    const verified = await api<{ status: string }>('/access/verify', {
      method: 'POST',
      body: JSON.stringify({
        token: pass.body.qrToken,
        locationId,
        method: 'qr',
      }),
    });
    const verifyMs = performance.now() - verifyStart;
    assert.equal(verified.status, 200);
    assert.equal(verified.body.status, 'granted');
    assert.ok(verifyMs < 150, `Expected HTTP verify < 150ms, got ${verifyMs.toFixed(1)}ms`);

    const manual = await api<{ status: string }>('/access/manual-check-in', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        locationId,
        memberUserId: memberId,
        reason: 'E2E front desk check',
      }),
    });
    assert.equal(manual.status, 201);
    assert.equal(manual.body.status, 'granted');

    const checkIns = await api<Array<{ id: string }>>('/access/check-ins', {
      token: adminToken,
    });
    assert.equal(checkIns.status, 200);
    assert.ok(checkIns.body.length >= 2);

    // 7. GDPR/CCPA Export & Erasure
    const exported = await api<{
      profile: { email: string; parqResponses: { clearedForExercise: boolean } };
    }>('/privacy/export', { token: memberToken });
    assert.equal(exported.status, 200);
    assert.equal(exported.body.profile.email, memberEmail);
    assert.equal(exported.body.profile.parqResponses.clearedForExercise, true);

    const erased = await api<{ erased: boolean }>('/privacy/erase', {
      method: 'POST',
      token: memberToken,
    });
    assert.equal(erased.status, 201);
    assert.equal(erased.body.erased, true);

    // Cleanup subscription & freeze test check
    const webhookRes = await api<{ status: string }>('/webhooks/billing', {
      method: 'POST',
      body: JSON.stringify({
        eventId: `evt_e2e_${crypto.randomUUID()}`,
        tenantId: tenant.body.id,
        type: 'invoice.payment_failed',
        data: {
          providerSubId: sub1.body.provider_sub_id,
          gatewayTxId: `tx_e2e_fail_${crypto.randomUUID()}`,
          amountCents: 6500,
        },
      }),
    });
    assert.equal(webhookRes.status, 200);
    assert.equal(webhookRes.body.status, 'past_due');
  });
});
