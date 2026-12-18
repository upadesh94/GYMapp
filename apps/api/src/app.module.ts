import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessController } from './access/access.controller';
import { AccessService } from './access/access.service';
import { TurnstileAdapterService } from './access/turnstile-adapter.service';
import { WalletPassService } from './access/wallet-pass.service';
import { AnalyticsController } from './analytics/analytics.controller';
import { AnalyticsService } from './analytics/analytics.service';
import { AuditService } from './audit/audit.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { BillingService } from './billing/billing.service';
import { DunningService } from './billing/dunning.service';
import { DunningWorker } from './billing/dunning.worker';
import { PaymentGatewayService } from './billing/payment-gateway.service';
import { PlansController } from './billing/plans.controller';
import { SubscriptionsController } from './billing/subscriptions.controller';
import { WebhooksController } from './billing/webhooks.controller';
import { WebhooksService } from './billing/webhooks.service';
import { RateLimitGuard } from './common/rate-limit.guard';
import { RolesGuard } from './common/roles.guard';
import { PrivacyController } from './compliance/privacy.controller';
import { PrivacyService } from './compliance/privacy.service';
import { DatabaseService } from './database/database.service';
import { HealthController } from './health.controller';
import { NotificationService } from './notifications/notification.service';
import { NotificationWorker } from './notifications/notification.worker';
import { RedisService } from './redis/redis.service';
import { BookingsController } from './scheduling/bookings.controller';
import { ClassesController } from './scheduling/classes.controller';
import { LocationsController } from './scheduling/locations.controller';
import { SchedulingService } from './scheduling/scheduling.service';
import { PiiEncryptionService } from './security/pii-encryption.service';
import { TenantsController } from './tenants/tenants.controller';
import { UsersController } from './users/users.controller';

@Module({
  imports: [],
  controllers: [
    HealthController,
    TenantsController,
    AuthController,
    UsersController,
    PlansController,
    SubscriptionsController,
    WebhooksController,
    LocationsController,
    ClassesController,
    BookingsController,
    AccessController,
    PrivacyController,
    AnalyticsController,
  ],
  providers: [
    DatabaseService,
    RedisService,
    AuditService,
    AuthService,
    RolesGuard,
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    PaymentGatewayService,
    BillingService,
    DunningService,
    DunningWorker,
    WebhooksService,
    SchedulingService,
    TurnstileAdapterService,
    WalletPassService,
    AccessService,
    PiiEncryptionService,
    NotificationService,
    NotificationWorker,
    PrivacyService,
    AnalyticsService,
  ],
})
export class AppModule {}
