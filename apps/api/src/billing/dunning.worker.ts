import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { DatabaseService } from '../database/database.service';
import { DunningRetryJob, DunningService } from './dunning.service';
import { PaymentGatewayService } from './payment-gateway.service';

@Injectable()
export class DunningWorker implements OnModuleInit, OnModuleDestroy {
  private worker?: Worker<DunningRetryJob>;

  constructor(
    private readonly db: DatabaseService,
    private readonly gateway: PaymentGatewayService,
    private readonly dunning: DunningService,
  ) {}

  onModuleInit(): void {
    const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.worker = new Worker<DunningRetryJob>(
      'billing-dunning',
      async (job) => {
        const { tenantId, subscriptionId, providerSubId, attempt } = job.data;
        const result = await this.gateway.retryInvoice(providerSubId);

        if (result.status === 'succeeded') {
          await this.db.queryWithTenant(
            tenantId,
            `UPDATE subscriptions SET status = 'active' WHERE id = $1`,
            [subscriptionId],
          );
          return;
        }

        if (attempt >= 3) {
          await this.db.queryWithTenant(
            tenantId,
            `UPDATE subscriptions SET status = 'canceled' WHERE id = $1`,
            [subscriptionId],
          );
          return;
        }

        await this.dunning.scheduleRetry({
          tenantId,
          subscriptionId,
          providerSubId,
          attempt: attempt + 1,
        });
      },
      {
        connection: {
          host: redisUrl.hostname,
          port: Number(redisUrl.port || 6379),
        },
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }
}
