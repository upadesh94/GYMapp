import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithUser } from '../common/auth.types';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { BillingService } from './billing.service';

interface CreateSubscriptionDto {
  planId: string;
  paymentMethodToken: string;
}

interface FreezeSubscriptionDto {
  freezeStart: string;
  freezeEnd: string;
}

@ApiTags('subscriptions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly billingService: BillingService) {}

  @Get('me')
  @ApiOperation({ summary: 'List subscriptions belonging to the authenticated member' })
  async getMySubscriptions(@Req() req: RequestWithUser) {
    return this.billingService.listUserSubscriptions(req.user!);
  }

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique client-generated key to prevent duplicate charges',
  })
  @ApiOperation({
    summary: 'Create subscription using tokenized payment method (idempotent)',
  })
  async createSubscription(
    @Req() req: RequestWithUser,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: CreateSubscriptionDto,
  ) {
    return this.billingService.createSubscription(
      req.user!,
      body.planId,
      body.paymentMethodToken,
      idempotencyKey,
    );
  }

  @Post(':id/freeze')
  @ApiOperation({
    summary: 'Pause billing and facility access for a specified date range',
  })
  async freezeSubscription(
    @Req() req: RequestWithUser,
    @Param('id') subscriptionId: string,
    @Body() body: FreezeSubscriptionDto,
  ) {
    return this.billingService.freezeSubscription(
      req.user!,
      subscriptionId,
      body.freezeStart,
      body.freezeEnd,
    );
  }
}
