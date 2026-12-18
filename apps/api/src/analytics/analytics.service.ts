import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface OperationalOverview {
  activeSubscriptions: number;
  totalRevenueCents: number;
  grantedCheckIns: number;
  deniedCheckIns: number;
  confirmedBookings: number;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly db: DatabaseService) {}

  async getOverview(tenantId: string): Promise<OperationalOverview> {
    return this.db.withTenant(tenantId, async (client) => {
      const subRes = await client.query<{ count: string }>(
        `SELECT COUNT(*) FROM subscriptions WHERE status = 'active'`,
      );
      const revRes = await client.query<{ sum: string | null }>(
        `SELECT COALESCE(SUM(amount_cents), 0) AS sum FROM transactions WHERE status = 'succeeded'`,
      );
      const checkInRes = await client.query<{
        granted: string;
        denied: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'granted') AS granted,
           COUNT(*) FILTER (WHERE status = 'denied') AS denied
         FROM check_ins`,
      );
      const bookingRes = await client.query<{ count: string }>(
        `SELECT COUNT(*) FROM bookings WHERE status = 'confirmed'`,
      );

      return {
        activeSubscriptions: Number(subRes.rows[0].count),
        totalRevenueCents: Number(revRes.rows[0].sum ?? 0),
        grantedCheckIns: Number(checkInRes.rows[0].granted),
        deniedCheckIns: Number(checkInRes.rows[0].denied),
        confirmedBookings: Number(bookingRes.rows[0].count),
      };
    });
  }
}
