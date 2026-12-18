import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AccessService, VerifyAccessInput } from './access.service';

interface ManualCheckInDto {
  locationId: string;
  memberUserId: string;
  reason: string;
}

@ApiTags('access')
@Controller('access')
export class AccessController {
  constructor(private readonly accessService: AccessService) {}

  @Get('pass')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Generate rotating 30-second HMAC-signed QR/NFC payload + offline token + Wallet passes',
  })
  async getPass(@Req() req: RequestWithUser) {
    return this.accessService.generatePass(req.user!);
  }

  @Post('verify')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Hardware turnstile/kiosk endpoint validating pass signature and active subscription (<150ms p99)',
  })
  async verifyPass(@Body() body: VerifyAccessInput) {
    return this.accessService.verifyPass(body);
  }

  @Get('check-ins')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff', 'admin')
  @ApiOperation({ summary: 'List recent member check-in attempts (staff/admin)' })
  async listCheckIns(
    @Req() req: RequestWithUser,
    @Query('limit') limit = '25',
  ) {
    return this.accessService.listRecentCheckIns(
      req.user!.tenantId,
      Math.min(100, Math.max(1, Number(limit) || 25)),
    );
  }

  @Post('manual-check-in')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff', 'admin')
  @ApiOperation({
    summary: 'Staff/admin manual check-in override with immutable audit log',
  })
  async manualCheckIn(
    @Req() req: RequestWithUser,
    @Body() body: ManualCheckInDto,
  ) {
    return this.accessService.manualCheckIn(
      req.user!,
      body.locationId,
      body.memberUserId,
      body.reason,
    );
  }
}
