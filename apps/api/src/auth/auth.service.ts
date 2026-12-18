import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, UserRole } from '../common/auth.types';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { PiiEncryptionService } from '../security/pii-encryption.service';

interface UserRow {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  role: UserRole;
  status: string;
  mfa_enabled: boolean;
  mfa_secret: string | null;
}

interface RefreshTokenPayload {
  sub: string;
  tenantId: string;
  role: UserRole;
  email: string;
  familyId: string;
  type: 'refresh';
}

export interface RegisterMemberInput {
  tenantId?: string;
  tenantSlug?: string;
  email: string;
  password: string;
  phone?: string;
  emergencyContact?: Record<string, unknown>;
  parqResponses?: Record<string, unknown>;
}

const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly pii: PiiEncryptionService,
  ) {}

  private get accessSecret(): string {
    return process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
  }

  private get refreshSecret(): string {
    return (
      process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-in-prod'
    );
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async resolveTenantId(input: {
    tenantId?: string;
    tenantSlug?: string;
  }): Promise<string> {
    if (input.tenantId) {
      return input.tenantId;
    }
    if (input.tenantSlug) {
      const tenant = await this.db.resolveTenantBySlug(input.tenantSlug);
      if (!tenant) {
        throw new NotFoundException(`Tenant '${input.tenantSlug}' not found`);
      }
      return tenant.id;
    }
    throw new BadRequestException('Either tenantId or tenantSlug is required');
  }

  private async issueTokenPair(
    user: AuthenticatedUser,
    familyId?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: AuthenticatedUser }> {
    const resolvedFamilyId = familyId ?? crypto.randomUUID();

    const accessToken = jwt.sign(
      {
        sub: user.userId,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
        jti: crypto.randomUUID(),
        type: 'access',
      },
      this.accessSecret,
      { expiresIn: '15m' },
    );

    const refreshToken = jwt.sign(
      {
        sub: user.userId,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
        familyId: resolvedFamilyId,
        jti: crypto.randomUUID(),
        type: 'refresh',
      },
      this.refreshSecret,
      { expiresIn: '30d' },
    );

    await this.redis.client.set(
      `refresh_family:${resolvedFamilyId}`,
      this.hashToken(refreshToken),
      'EX',
      REFRESH_TTL_SECONDS,
    );

    return { accessToken, refreshToken, user };
  }

  async register(input: RegisterMemberInput) {
    if (!input.email || !input.password || input.password.length < 8) {
      throw new BadRequestException(
        'Valid email and password (min 8 chars) are required',
      );
    }
    const tenantId = await this.resolveTenantId(input);
    const normalizedEmail = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 10);
    const parqEncrypted = input.parqResponses
      ? this.pii.encryptJson(input.parqResponses)
      : null;

    const createdUser = await this.db.withTenant(tenantId, async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE email = $1`,
        [normalizedEmail],
      );
      if (existing.rows[0]) {
        throw new ConflictException('Email is already registered for this gym');
      }

      const res = await client.query<{
        id: string;
        tenant_id: string;
        email: string;
        role: UserRole;
      }>(
        `INSERT INTO users (
           tenant_id, email, phone, password_hash, role,
           emergency_contact, parq_responses_encrypted
         )
         VALUES ($1, $2, $3, $4, 'member', $5::jsonb, $6)
         RETURNING id, tenant_id, email, role`,
        [
          tenantId,
          normalizedEmail,
          input.phone ?? null,
          passwordHash,
          JSON.stringify(input.emergencyContact ?? {}),
          parqEncrypted,
        ],
      );
      return res.rows[0];
    });

    await this.audit.record({
      tenantId,
      actorId: createdUser.id,
      action: 'auth.registered',
      resourceType: 'user',
      resourceId: createdUser.id,
    });

    return this.issueTokenPair({
      userId: createdUser.id,
      tenantId: createdUser.tenant_id,
      role: createdUser.role,
      email: createdUser.email,
    });
  }

  async login(
    tenantRef: string | { tenantId?: string; tenantSlug?: string },
    email: string,
    password: string,
    mfaCode?: string,
  ): Promise<
    | { mfaRequired: true }
    | {
        accessToken: string;
        refreshToken: string;
        user: AuthenticatedUser;
        mfaRequired: false;
      }
  > {
    const tenantId =
      typeof tenantRef === 'string'
        ? tenantRef
        : await this.resolveTenantId(tenantRef);

    const result = await this.db.queryWithTenant<UserRow>(
      tenantId,
      `SELECT id, tenant_id, email, password_hash, role, status, mfa_enabled, mfa_secret
       FROM users
       WHERE email = $1`,
      [email.trim().toLowerCase()],
    );

    const user = result.rows[0];
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (
      (user.role === 'staff' || user.role === 'admin') &&
      user.mfa_enabled &&
      user.mfa_secret
    ) {
      if (!mfaCode) {
        return { mfaRequired: true };
      }
      const mfaValid = authenticator.verify({
        token: mfaCode,
        secret: user.mfa_secret,
      });
      if (!mfaValid) {
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    const tokens = await this.issueTokenPair({
      userId: user.id,
      tenantId: user.tenant_id,
      role: user.role,
      email: user.email,
    });

    await this.audit.record({
      tenantId: user.tenant_id,
      actorId: user.id,
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user.id,
    });

    return { ...tokens, mfaRequired: false };
  }

  async refresh(
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: AuthenticatedUser }> {
    let payload: RefreshTokenPayload;
    try {
      payload = jwt.verify(
        refreshToken,
        this.refreshSecret,
      ) as RefreshTokenPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.familyId) {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    const redisKey = `refresh_family:${payload.familyId}`;
    const storedHash = await this.redis.client.get(redisKey);
    const incomingHash = this.hashToken(refreshToken);

    if (!storedHash || storedHash !== incomingHash) {
      await this.redis.client.del(redisKey);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    return this.issueTokenPair(
      {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
        email: payload.email,
      },
      payload.familyId,
    );
  }

  async setupMfa(
    user: AuthenticatedUser,
  ): Promise<{ secret: string; otpauthUrl: string }> {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'GymApp', secret);

    await this.db.queryWithTenant(
      user.tenantId,
      `UPDATE users SET mfa_secret = $1 WHERE id = $2`,
      [secret, user.userId],
    );

    return { secret, otpauthUrl };
  }

  async verifyAndEnableMfa(
    user: AuthenticatedUser,
    code: string,
  ): Promise<{ mfaEnabled: boolean }> {
    const res = await this.db.queryWithTenant<{ mfa_secret: string | null }>(
      user.tenantId,
      `SELECT mfa_secret FROM users WHERE id = $1`,
      [user.userId],
    );

    const secret = res.rows[0]?.mfa_secret;
    if (!secret) {
      throw new BadRequestException('MFA setup has not been initiated');
    }

    const valid = authenticator.verify({ token: code, secret });
    if (!valid) {
      throw new UnauthorizedException('Invalid MFA verification code');
    }

    await this.db.queryWithTenant(
      user.tenantId,
      `UPDATE users SET mfa_enabled = true WHERE id = $1`,
      [user.userId],
    );

    await this.audit.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      action: 'auth.mfa_enabled',
      resourceType: 'user',
      resourceId: user.userId,
    });

    return { mfaEnabled: true };
  }
}
