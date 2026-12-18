import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { DunningService } from './dunning.service';

export interface BillingWebhookEvent {
  eventId: string;
  tenantId: string;
  type: 'invoice.paid' | 'invoice.payment_failed';
  data: {
    providerSubId: string;
    gatewayTxId: string;
    amountCents: number;
    periodStart?: string;
    periodEnd?: string;
  };
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly db: DatabaseService,
    private readonly dunning: DunningService,
  ) {}

  async handleBillingEvent(
    event: BillingWebhookEvent,
  ): Promise<{ deduplicated: boolean; status: string }> {
    const result = await this.db.withTenant(event.tenantId, async (client) => {
      // 1. Idempotent event deduplication
      const inserted = await client.query<{ provider_event_id: string }>(
        `INSERT INTO webhook_events (provider_event_id, tenant_id, event_type)
         VALUES ($1, $2, $3)
         ON CONFLICT (provider_event_id) DO NOTHING
         RETURNING provider_event_id`,
        [event.eventId, event.tenantId, event.type],
      );

      if (inserted.rows.length === 0) {
        return { deduplicated: true, status: 'already_processed' as const };
      }

      // 2. Locate subscription by provider_sub_id
      const subRes = await client.query<{
        id: string;
        user_id: string;
        provider_sub_id: string;
      }>(
        `SELECT id, user_id, provider_sub_id
         FROM subscriptions
         WHERE provider_sub_id = $1`,
        [event.data.providerSubId],
      );
      const sub = subRes.rows[0];
      if (!sub) {
        throw new NotFoundException('Subscription not found for webhook');
      }

      if (event.type === 'invoice.paid') {
        await client.query(
          `UPDATE subscriptions
           SET status = 'active',
               current_period_start = COALESCE($1::timestamptz, current_period_start),
               current_period_end = COALESCE($2::timestamptz, current_period_end)
           WHERE id = $3`,
          [
            event.data.periodStart ?? null,
            event.data.periodEnd ?? null,
            sub.id,
          ],
        );

        await client.query(
          `INSERT INTO transactions (
             tenant_id, user_id, subscription_id, amount_cents, status, gateway_tx_id
           )
           VALUES ($1, $2, $3, $4, 'succeeded', $5)
           ON CONFLICT (tenant_id, gateway_tx_id) DO NOTHING`,
          [
            event.tenantId,
            sub.user_id,
            sub.id,
            event.data.amountCents,
            event.data.gatewayTxId,
          ],
        );

        return { deduplicated: false, status: 'active' as const };
      }

      // invoice.payment_failed
      await client.query(
        `UPDATE subscriptions SET status = 'past_due' WHERE id = $1`,
        [sub.id],
      );

      await client.query(
        `INSERT INTO transactions (
           tenant_id, user_id, subscription_id, amount_cents, status, gateway_tx_id
         )
         VALUES ($1, $2, $3, $4, 'failed', $5)
         ON CONFLICT (tenant_id, gateway_tx_id) DO NOTHING`,
        [
          event.tenantId,
          sub.user_id,
          sub.id,
          event.data.amountCents,
          event.data.gatewayTxId,
        ],
      );

      return {
        deduplicated: false,
        status: 'past_due' as const,
        subscriptionId: sub.id,
      };
    });

    if (!result.deduplicated && result.status === 'past_due' && 'subscriptionId' in result) {
      await this.dunning.scheduleRetry({
        tenantId: event.tenantId,
        subscriptionId: result.subscriptionId!,
        providerSubId: event.data.providerSubId,
        attempt: 1,
      });
    }

    return { deduplicated: result.deduplicated, status: result.status };
  }
}
