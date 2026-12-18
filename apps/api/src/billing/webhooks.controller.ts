import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { BillingWebhookEvent, WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('billing')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Idempotent billing webhook handler (invoice.paid, invoice.payment_failed)',
  })
  async handleBillingWebhook(
    @Headers('x-webhook-signature') signature: string | undefined,
    @Body() event: BillingWebhookEvent,
  ) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (secret) {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(event))
        .digest('hex');
      if (!signature || signature !== expected) {
        throw new UnauthorizedException('Invalid webhook signature');
      }
    }
    return this.webhooksService.handleBillingEvent(event);
  }
}
