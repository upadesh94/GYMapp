import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AuthService, RegisterMemberInput } from './auth.service';

interface LoginDto {
  tenantId?: string;
  tenantSlug?: string;
  email: string;
  password: string;
  mfaCode?: string;
}

interface RefreshDto {
  refreshToken: string;
}

interface VerifyMfaDto {
  code: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new gym member inside a tenant' })
  async register(@Body() body: RegisterMemberInput) {
    return this.authService.register(body);
  }

  @Post('login')
  @ApiOperation({
    summary: 'Issue 15m JWT access token and 30d rotating refresh token',
  })
  async login(@Body() body: LoginDto) {
    return this.authService.login(
      { tenantId: body.tenantId, tenantSlug: body.tenantSlug },
      body.email,
      body.password,
      body.mfaCode,
    );
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue new token pair' })
  async refresh(@Body() body: RefreshDto) {
    return this.authService.refresh(body.refreshToken);
  }

  @Post('mfa/setup')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff', 'admin')
  @ApiOperation({ summary: 'Generate TOTP MFA secret for staff/admin' })
  async setupMfa(@Req() req: RequestWithUser) {
    return this.authService.setupMfa(req.user!);
  }

  @Post('mfa/verify')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff', 'admin')
  @ApiOperation({ summary: 'Verify TOTP code and enable MFA' })
  async verifyMfa(@Req() req: RequestWithUser, @Body() body: VerifyMfaDto) {
    return this.authService.verifyAndEnableMfa(req.user!, body.code);
  }
}
