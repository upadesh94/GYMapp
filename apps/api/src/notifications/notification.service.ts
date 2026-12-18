import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DatabaseService } from '../database/database.service';

export type NotificationChannel = 'push' | 'sms' | 'email';

export interface DispatchNotificationInput {
  tenantId: string;
  userId: string;
  channel: NotificationChannel;
  templateKey: string;
  variables?: Record<string, unknown>;
}

@Injectable()
export class NotificationService implements OnModuleDestroy {
  private readonly queue: Queue<DispatchNotificationInput>;

  constructor(private readonly db: DatabaseService) {
    const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.queue = new Queue<DispatchNotificationInput>('notifications', {
      connection: {
        host: redisUrl.hostname,
        port: Number(redisUrl.port || 6379),
      },
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  async dispatch(input: DispatchNotificationInput): Promise<{ logId: string }> {
    const res = await this.db.queryWithTenant<{ id: string }>(
      input.tenantId,
      `INSERT INTO notification_logs (tenant_id, user_id, channel, template_key, status)
       VALUES ($1, $2, $3, $4, 'queued')
       RETURNING id`,
      [input.tenantId, input.userId, input.channel, input.templateKey],
    );
    const logId = res.rows[0].id;

    await this.queue.add(`${input.channel}-${input.templateKey}`, input, {
      jobId: `notif-${logId}`,
      removeOnComplete: true,
    });

    return { logId };
  }
}
