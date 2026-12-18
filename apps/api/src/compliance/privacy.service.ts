import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/auth.types';
import { DatabaseService } from '../database/database.service';
import { PiiEncryptionService } from '../security/pii-encryption.service';

@Injectable()
export class PrivacyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly pii: PiiEncryptionService,
    private readonly audit: AuditService,
  ) {}

  async exportUserData(user: AuthenticatedUser) {
    return this.db.withTenant(user.tenantId, async (client) => {
      const userRes = await client.query<{
        id: string;
        email: string;
        phone: string | null;
        role: string;
        status: string;
        emergency_contact: Record<string, unknown>;
        parq_responses_encrypted: string | null;
        created_at: string;
      }>(
        `SELECT id, email, phone, role, status, emergency_contact,
                parq_responses_encrypted, created_at
         FROM users WHERE id = $1`,
        [user.userId],
      );

      const profile = userRes.rows[0] ?? null;
      const parqResponses = profile?.parq_responses_encrypted
        ? this.pii.decryptJson(profile.parq_responses_encrypted)
        : null;

      const subs = await client.query(
        `SELECT id, plan_id, status, current_period_start, current_period_end, created_at
         FROM subscriptions WHERE user_id = $1`,
        [user.userId],
      );
      const bookings = await client.query(
        `SELECT id, schedule_id, status, booked_at, canceled_at
         FROM bookings WHERE user_id = $1`,
        [user.userId],
      );
      const checkIns = await client.query(
        `SELECT id, location_id, method, status, denial_reason, checked_in_at
         FROM check_ins WHERE user_id = $1`,
        [user.userId],
      );
      const transactions = await client.query(
        `SELECT id, subscription_id, amount_cents, status, created_at
         FROM transactions WHERE user_id = $1`,
        [user.userId],
      );

      await client.query(
        `INSERT INTO privacy_requests (tenant_id, user_id, request_type, status)
         VALUES ($1, $2, 'export', 'completed')`,
        [user.tenantId, user.userId],
      );

      return {
        exportedAt: new Date().toISOString(),
        profile: profile
          ? {
              id: profile.id,
              email: profile.email,
              phone: profile.phone,
              role: profile.role,
              status: profile.status,
              emergencyContact: profile.emergency_contact,
              parqResponses,
              createdAt: profile.created_at,
            }
          : null,
        subscriptions: subs.rows,
        bookings: bookings.rows,
        checkIns: checkIns.rows,
        transactions: transactions.rows,
      };
    });
  }

  async eraseUserData(
    user: AuthenticatedUser,
  ): Promise<{ erased: boolean; anonymizedEmail: string }> {
    const anonymizedEmail = `erased-${user.userId}@anonymized.invalid`;

    await this.db.withTenant(user.tenantId, async (client) => {
      await client.query(
        `UPDATE users
         SET email = $1,
             phone = NULL,
             password_hash = 'ERASED',
             emergency_contact = '{}'::jsonb,
             parq_responses_encrypted = NULL,
             mfa_enabled = false,
             mfa_secret = NULL,
             status = 'deleted',
             erased_at = now()
         WHERE id = $2`,
        [anonymizedEmail, user.userId],
      );

      await client.query(
        `INSERT INTO privacy_requests (tenant_id, user_id, request_type, status)
         VALUES ($1, $2, 'erasure', 'completed')`,
        [user.tenantId, user.userId],
      );
    });

    await this.audit.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      action: 'privacy.erasure',
      resourceType: 'user',
      resourceId: user.userId,
    });

    return { erased: true, anonymizedEmail };
  }
}
