import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { BillingService } from './billing.service';

interface CreatePlanDto {
  name: string;
  billingCycle: 'monthly' | 'annual' | 'drop_in';
  priceCents: number;
  classCredits?: number | null;
  accessRules?: Record<string, unknown>;
}

@ApiTags('plans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('plans')
export class PlansController {
  constructor(private readonly billingService: BillingService) {}

  @Get()
  @ApiOperation({
    summary: 'List active membership tiers and drop-in packs for the tenant',
  })
  async listPlans(@Req() req: RequestWithUser) {
    return this.billingService.listActivePlans(req.user!.tenantId);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Create a new membership plan (admin only)' })
  async createPlan(@Req() req: RequestWithUser, @Body() body: CreatePlanDto) {
    return this.billingService.createPlan(req.user!, body);
  }
}
