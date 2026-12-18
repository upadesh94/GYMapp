import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { DatabaseService } from '../database/database.service';

interface UserProfileRow {
  id: string;
  tenant_id: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  mfa_enabled: boolean;
  created_at: string;
}

interface ActiveSubRow {
  status: string;
  remaining_credits: number | null;
}

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly db: DatabaseService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Return authenticated user profile, membership status, and remaining credits',
  })
  async getMe(@Req() req: RequestWithUser) {
    const authUser = req.user!;
    return this.db.withTenant(authUser.tenantId, async (client) => {
      const userRes = await client.query<UserProfileRow>(
        `SELECT id, tenant_id, email, phone, role, status, mfa_enabled, created_at
         FROM users
         WHERE id = $1`,
        [authUser.userId],
      );

      const subRes = await client.query<ActiveSubRow>(
        `SELECT status, remaining_credits
         FROM subscriptions
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [authUser.userId],
      );

      const latestSub = subRes.rows[0];

      return {
        user: userRes.rows[0] ?? null,
        activeMembershipStatus: latestSub?.status ?? null,
        remainingClassCredits: latestSub?.remaining_credits ?? 0,
      };
    });
  }
}
