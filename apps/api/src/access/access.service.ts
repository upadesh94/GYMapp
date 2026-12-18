import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/auth.types';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { HardwareVendor, TurnstileAdapterService } from './turnstile-adapter.service';
import { WalletPassPayload, WalletPassService } from './wallet-pass.service';

export interface SignedAccessPayload {
  tenantId: string;
  userId: string;
  iat: number;
  exp: number;
  nonce: string;
  mode: 'online_30s' | 'offline_12h';
}

export interface VerifyAccessInput {
  token: string;
  locationId: string;
  method: 'qr' | 'nfc';
  vendor?: HardwareVendor;
  turnstileId?: string;
}

export interface VerifyAccessResult {
  status: 'granted' | 'denied';
  denialReason: string | null;
  userId: string | null;
  dispatchedUnlock: boolean;
}

interface CachedSubscriptionAccess {
  status: string;
  allowedLocationIds: string[] | null;
}

@Injectable()
export class AccessService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly turnstile: TurnstileAdapterService,
    private readonly wallet: WalletPassService,
  ) {}

  private get hmacSecret(): string {
    return (
      process.env.ACCESS_PASS_HMAC_SECRET ?? 'dev-hmac-secret-change-in-prod'
    );
  }

  private signPayload(payload: SignedAccessPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const sig = crypto
      .createHmac('sha256', this.hmacSecret)
      .update(encoded)
      .digest('hex');
    return `${encoded}.${sig}`;
  }

  private parseAndVerifyToken(token: string): SignedAccessPayload | null {
    const parts = token.split('.');
    if (parts.length !== 2) {
      return null;
    }
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.hmacSecret)
      .update(encoded)
      .digest('hex');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    try {
      return JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as SignedAccessPayload;
    } catch {
      return null;
    }
  }

  async generatePass(user: AuthenticatedUser): Promise<{
    qrToken: string;
    expiresInSeconds: number;
    offlineToken: string;
    offlineExpiresInSeconds: number;
    wallet: WalletPassPayload;
  }> {
    const nowSec = Math.floor(Date.now() / 1000);

    const qrToken = this.signPayload({
      tenantId: user.tenantId,
      userId: user.userId,
      iat: nowSec,
      exp: nowSec + 30,
      nonce: crypto.randomUUID(),
      mode: 'online_30s',
    });

    const offlineToken = this.signPayload({
      tenantId: user.tenantId,
      userId: user.userId,
      iat: nowSec,
      exp: nowSec + 12 * 3600,
      nonce: crypto.randomUUID(),
      mode: 'offline_12h',
    });

    return {
      qrToken,
      expiresInSeconds: 30,
      offlineToken,
      offlineExpiresInSeconds: 12 * 3600,
      wallet: this.wallet.generateWalletPayloads(user, qrToken),
    };
  }

  private async getSubscriptionAccess(
    tenantId: string,
    userId: string,
  ): Promise<CachedSubscriptionAccess | null> {
    const cacheKey = `access:sub:${tenantId}:${userId}`;
    const cached = await this.redis.client.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as CachedSubscriptionAccess;
    }

    const res = await this.db.queryWithTenant<{
      status: string;
      access_rules: { allowedLocationIds?: string[] } | null;
    }>(
      tenantId,
      `SELECT s.status, mp.access_rules
       FROM subscriptions s
       JOIN membership_plans mp ON mp.id = s.plan_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC
       LIMIT 1`,
      [userId],
    );

    const row = res.rows[0];
    if (!row) {
      return null;
    }

    const value: CachedSubscriptionAccess = {
      status: row.status,
      allowedLocationIds: row.access_rules?.allowedLocationIds ?? null,
    };

    await this.redis.client.set(cacheKey, JSON.stringify(value), 'EX', 60);
    return value;
  }

  async verifyPass(input: VerifyAccessInput): Promise<VerifyAccessResult> {
    const payload = this.parseAndVerifyToken(input.token);
    if (!payload) {
      return {
        status: 'denied',
        denialReason: 'invalid_signature',
        userId: null,
        dispatchedUnlock: false,
      };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > payload.exp) {
      await this.recordCheckIn(
        payload.tenantId,
        input.locationId,
        payload.userId,
        input.method,
        'denied',
        'pass_expired',
      );
      return {
        status: 'denied',
        denialReason: 'pass_expired',
        userId: payload.userId,
        dispatchedUnlock: false,
      };
    }

    const subAccess = await this.getSubscriptionAccess(
      payload.tenantId,
      payload.userId,
    );

    let denialReason: string | null = null;
    if (!subAccess || subAccess.status !== 'active') {
      denialReason = 'subscription_inactive';
    } else if (
      subAccess.allowedLocationIds &&
      !subAccess.allowedLocationIds.includes(input.locationId)
    ) {
      denialReason = 'location_not_allowed';
    }

    const status = denialReason ? 'denied' : 'granted';
    await this.recordCheckIn(
      payload.tenantId,
      input.locationId,
      payload.userId,
      input.method,
      status,
      denialReason,
    );

    let dispatchedUnlock = false;
    if (status === 'granted' && input.vendor && input.turnstileId) {
      const unlockRes = await this.turnstile.dispatchUnlock({
        vendor: input.vendor,
        tenantId: payload.tenantId,
        locationId: input.locationId,
        turnstileId: input.turnstileId,
        userId: payload.userId,
      });
      dispatchedUnlock = unlockRes.dispatched;
    }

    return {
      status,
      denialReason,
      userId: payload.userId,
      dispatchedUnlock,
    };
  }

  private async recordCheckIn(
    tenantId: string,
    locationId: string,
    userId: string,
    method: 'qr' | 'nfc' | 'manual',
    status: 'granted' | 'denied',
    denialReason: string | null,
  ): Promise<void> {
    await this.db.queryWithTenant(
      tenantId,
      `INSERT INTO check_ins (tenant_id, location_id, user_id, method, status, denial_reason)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenantId, locationId, userId, method, status, denialReason],
    );
  }

  async manualCheckIn(
    staffUser: AuthenticatedUser,
    locationId: string,
    memberUserId: string,
    reason: string,
  ): Promise<{ status: 'granted'; method: 'manual' }> {
    await this.recordCheckIn(
      staffUser.tenantId,
      locationId,
      memberUserId,
      'manual',
      'granted',
      null,
    );

    await this.audit.record({
      tenantId: staffUser.tenantId,
      actorId: staffUser.userId,
      action: 'access.manual_override',
      resourceType: 'user',
      resourceId: memberUserId,
      metadata: { locationId, reason },
    });

    return { status: 'granted', method: 'manual' };
  }

  async listRecentCheckIns(tenantId: string, limit = 25) {
    const res = await this.db.queryWithTenant(
      tenantId,
      `SELECT ci.id, ci.location_id, l.name AS location_name, ci.user_id,
              u.email AS user_email, ci.method, ci.status, ci.denial_reason, ci.checked_in_at
       FROM check_ins ci
       JOIN locations l ON l.id = ci.location_id
       JOIN users u ON u.id = ci.user_id
       ORDER BY ci.checked_in_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows;
  }
}
