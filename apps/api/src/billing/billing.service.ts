import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/auth.types';
import { DatabaseService } from '../database/database.service';
import { PaymentGatewayService } from './payment-gateway.service';

export interface MembershipPlanRow {
  id: string;
  tenant_id: string;
  name: string;
  billing_cycle: 'monthly' | 'annual' | 'drop_in';
  price_cents: number;
  class_credits: number | null;
  access_rules: Record<string, unknown>;
  is_active: boolean;
}

export interface SubscriptionRow {
  id: string;
  tenant_id: string;
  user_id: string;
  plan_id: string;
  status: 'active' | 'past_due' | 'frozen' | 'canceled';
  current_period_start: string;
  current_period_end: string;
  freeze_start: string | null;
  freeze_end: string | null;
  remaining_credits: number | null;
  provider_sub_id: string | null;
  created_at: string;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly gateway: PaymentGatewayService,
    private readonly audit: AuditService,
  ) {}

  async listActivePlans(tenantId: string): Promise<MembershipPlanRow[]> {
    const res = await this.db.queryWithTenant<MembershipPlanRow>(
      tenantId,
      `SELECT id, tenant_id, name, billing_cycle, price_cents, class_credits, access_rules, is_active
       FROM membership_plans
       WHERE is_active = true
       ORDER BY price_cents ASC`,
    );
    return res.rows;
  }

  async createPlan(
    user: AuthenticatedUser,
    input: {
      name: string;
      billingCycle: 'monthly' | 'annual' | 'drop_in';
      priceCents: number;
      classCredits?: number | null;
      accessRules?: Record<string, unknown>;
    },
  ): Promise<MembershipPlanRow> {
    if (!input.name || input.priceCents < 0) {
      throw new BadRequestException('Valid plan name and non-negative priceCents are required');
    }
    const res = await this.db.queryWithTenant<MembershipPlanRow>(
      user.tenantId,
      `INSERT INTO membership_plans (
         tenant_id, name, billing_cycle, price_cents, class_credits, access_rules, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, true)
       RETURNING id, tenant_id, name, billing_cycle, price_cents, class_credits, access_rules, is_active`,
      [
        user.tenantId,
        input.name,
        input.billingCycle,
        input.priceCents,
        input.classCredits ?? null,
        JSON.stringify(input.accessRules ?? {}),
      ],
    );
    await this.audit.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      action: 'plan.created',
      resourceType: 'membership_plan',
      resourceId: res.rows[0].id,
      metadata: { name: input.name, priceCents: input.priceCents },
    });
    return res.rows[0];
  }

  async listUserSubscriptions(user: AuthenticatedUser): Promise<SubscriptionRow[]> {
    const res = await this.db.queryWithTenant<SubscriptionRow>(
      user.tenantId,
      `SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC`,
      [user.userId],
    );
    return res.rows;
  }

  async createSubscription(
    user: AuthenticatedUser,
    planId: string,
    paymentMethodToken: string,
    idempotencyKey: string,
  ): Promise<SubscriptionRow> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    return this.db.withTenant(user.tenantId, async (client) => {
      // 1. Check idempotency cache inside the tenant-scoped transaction
      const existingKey = await client.query<{ response_body: SubscriptionRow }>(
        `SELECT response_body FROM idempotency_keys WHERE key = $1`,
        [idempotencyKey],
      );
      if (existingKey.rows[0]) {
        return existingKey.rows[0].response_body;
      }

      // 2. Fetch active plan
      const planRes = await client.query<MembershipPlanRow>(
        `SELECT id, tenant_id, name, billing_cycle, price_cents, class_credits, access_rules, is_active
         FROM membership_plans
         WHERE id = $1 AND is_active = true`,
        [planId],
      );
      const plan = planRes.rows[0];
      if (!plan) {
        throw new NotFoundException('Active membership plan not found');
      }

      // 3. Tokenized gateway charge (PCI-DSS SAQ-A)
      const charge = await this.gateway.createSubscription({
        tenantId: user.tenantId,
        userId: user.userId,
        planId: plan.id,
        amountCents: plan.price_cents,
        billingCycle: plan.billing_cycle,
        paymentMethodToken,
      });

      const periodStart = new Date();
      const periodEnd = new Date(periodStart);
      if (plan.billing_cycle === 'annual') {
        periodEnd.setFullYear(periodEnd.getFullYear() + 1);
      } else {
        periodEnd.setMonth(periodEnd.getMonth() + 1);
      }

      // 4. Insert subscription
      const subRes = await client.query<SubscriptionRow>(
        `INSERT INTO subscriptions (
           tenant_id, user_id, plan_id, status,
           current_period_start, current_period_end,
           remaining_credits, provider_sub_id
         )
         VALUES ($1, $2, $3, 'active', $4, $5, $6, $7)
         RETURNING *`,
        [
          user.tenantId,
          user.userId,
          plan.id,
          periodStart.toISOString(),
          periodEnd.toISOString(),
          plan.class_credits,
          charge.providerSubId,
        ],
      );
      const subscription = subRes.rows[0];

      // 5. Record transaction
      await client.query(
        `INSERT INTO transactions (
           tenant_id, user_id, subscription_id, amount_cents, status, gateway_tx_id
         )
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          user.tenantId,
          user.userId,
          subscription.id,
          plan.price_cents,
          charge.status,
          charge.gatewayTxId,
        ],
      );

      // 6. Persist idempotency response
      await client.query(
        `INSERT INTO idempotency_keys (tenant_id, key, response_status, response_body)
         VALUES ($1, $2, 201, $3::jsonb)`,
        [user.tenantId, idempotencyKey, JSON.stringify(subscription)],
      );

      // 7. Immutable audit log
      await client.query(
        `INSERT INTO audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'subscription.created', 'subscription', $3, $4::jsonb)`,
        [
          user.tenantId,
          user.userId,
          subscription.id,
          JSON.stringify({ planId: plan.id, amountCents: plan.price_cents }),
        ],
      );

      return subscription;
    });
  }

  async freezeSubscription(
    user: AuthenticatedUser,
    subscriptionId: string,
    freezeStartIso: string,
    freezeEndIso: string,
  ): Promise<SubscriptionRow> {
    const freezeStart = new Date(freezeStartIso);
    const freezeEnd = new Date(freezeEndIso);

    if (
      Number.isNaN(freezeStart.getTime()) ||
      Number.isNaN(freezeEnd.getTime()) ||
      freezeEnd <= freezeStart
    ) {
      throw new BadRequestException(
        'freezeEnd must be a valid date after freezeStart',
      );
    }

    const updated = await this.db.withTenant(user.tenantId, async (client) => {
      const existing = await client.query<SubscriptionRow>(
        `SELECT * FROM subscriptions WHERE id = $1`,
        [subscriptionId],
      );
      const sub = existing.rows[0];
      if (!sub) {
        throw new NotFoundException('Subscription not found');
      }

      const isPrivileged = user.role === 'staff' || user.role === 'admin';
      if (!isPrivileged && sub.user_id !== user.userId) {
        throw new ForbiddenException('Cannot freeze another member subscription');
      }

      if (sub.status === 'canceled') {
        throw new BadRequestException('Cannot freeze a canceled subscription');
      }

      const res = await client.query<SubscriptionRow>(
        `UPDATE subscriptions
         SET status = 'frozen', freeze_start = $1, freeze_end = $2
         WHERE id = $3
         RETURNING *`,
        [freezeStart.toISOString(), freezeEnd.toISOString(), subscriptionId],
      );
      return res.rows[0];
    });

    await this.audit.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      action: 'subscription.frozen',
      resourceType: 'subscription',
      resourceId: subscriptionId,
      metadata: {
        freezeStart: freezeStart.toISOString(),
        freezeEnd: freezeEnd.toISOString(),
      },
    });

    return updated;
  }
}
