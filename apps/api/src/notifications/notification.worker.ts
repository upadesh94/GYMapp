import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { DatabaseService } from '../database/database.service';
import { DispatchNotificationInput } from './notification.service';

@Injectable()
export class NotificationWorker implements OnModuleInit, OnModuleDestroy {
  private worker?: Worker<DispatchNotificationInput>;

  constructor(private readonly db: DatabaseService) {}

  onModuleInit(): void {
    const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    this.worker = new Worker<DispatchNotificationInput>(
      'notifications',
      async (job) => {
        const { tenantId } = job.data;
        const logId = job.id?.replace(/^notif-/, '');

        // In production, dispatch via FCM/APNs, Twilio, or SendGrid/SES
        // based on configured environment credentials.
        if (logId) {
          await this.db.queryWithTenant(
            tenantId,
            `UPDATE notification_logs SET status = 'sent' WHERE id = $1`,
            [logId],
          );
        }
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
