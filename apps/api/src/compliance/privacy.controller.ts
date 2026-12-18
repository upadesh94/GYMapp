import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PrivacyService } from './privacy.service';

@ApiTags('privacy')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Get('export')
  @ApiOperation({ summary: 'GDPR/CCPA self-service data export' })
  async exportData(@Req() req: RequestWithUser) {
    return this.privacyService.exportUserData(req.user!);
  }

  @Post('erase')
  @ApiOperation({
    summary:
      'GDPR/CCPA account erasure (anonymizes PII while retaining immutable financial/audit records)',
  })
  async eraseData(@Req() req: RequestWithUser) {
    return this.privacyService.eraseUserData(req.user!);
  }
}
