import { BadRequestException, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export interface CreateProviderSubscriptionInput {
  tenantId: string;
  userId: string;
  planId: string;
  amountCents: number;
  billingCycle: 'monthly' | 'annual' | 'drop_in';
  paymentMethodToken: string;
}

export interface ProviderChargeResult {
  providerSubId: string;
  gatewayTxId: string;
  status: 'succeeded' | 'failed';
}

/**
 * Payment gateway abstraction (Stripe Billing / Adyen / Razorpay).
 * Accepts only client-side tokenized payment methods (PCI-DSS SAQ-A).
 */
@Injectable()
export class PaymentGatewayService {
  async createSubscription(
    input: CreateProviderSubscriptionInput,
  ): Promise<ProviderChargeResult> {
    if (!input.paymentMethodToken || !input.paymentMethodToken.startsWith('tok_')) {
      throw new BadRequestException(
        'Invalid tokenized payment method (expected client-side token prefix tok_)',
      );
    }

    // In production, delegate to Stripe/Adyen/Razorpay SDK using STRIPE_SECRET_KEY.
    return {
      providerSubId: `sub_${crypto.randomUUID().replace(/-/g, '')}`,
      gatewayTxId: `tx_${crypto.randomUUID().replace(/-/g, '')}`,
      status: 'succeeded',
    };
  }

  async retryInvoice(providerSubId: string): Promise<{
    gatewayTxId: string;
    status: 'succeeded' | 'failed';
  }> {
    return {
      gatewayTxId: `tx_retry_${providerSubId}_${Date.now()}`,
      status: 'succeeded',
    };
  }
}
