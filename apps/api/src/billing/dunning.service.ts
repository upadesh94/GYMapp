import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';

export interface DunningRetryJob {
  tenantId: string;
  subscriptionId: string;
  providerSubId: string;
  attempt: number;
}

@Injectable()
export class DunningService implements OnModuleDestroy {
  private readonly queue: Queue<DunningRetryJob>;

  constructor() {
    const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.queue = new Queue<DunningRetryJob>('billing-dunning', {
      connection: {
        host: redisUrl.hostname,
        port: Number(redisUrl.port || 6379),
      },
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  /**
   * Enqueues an automated dunning retry with exponential backoff (1d, 3d, 7d).
   */
  async scheduleRetry(job: DunningRetryJob): Promise<void> {
    const delayMs =
      job.attempt === 1
        ? 24 * 60 * 60 * 1000
        : job.attempt === 2
          ? 3 * 24 * 60 * 60 * 1000
          : 7 * 24 * 60 * 60 * 1000;

    await this.queue.add(`dunning-attempt-${job.attempt}`, job, {
      jobId: `dunning-${job.subscriptionId}-attempt-${job.attempt}`,
      delay: delayMs,
      removeOnComplete: true,
    });
  }
}
