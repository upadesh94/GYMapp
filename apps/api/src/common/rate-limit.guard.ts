import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { RequestWithUser } from './auth.types';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<
      RequestWithUser & { ip?: string; path?: string }
    >();
    const tenantKey = req.user?.tenantId ?? 'public';
    const actorKey = req.user?.userId ?? req.ip ?? 'anonymous';
    const routeKey = `${actorKey}:${req.path ?? 'api'}`;

    const allowed = await this.redis.checkRateLimit(
      tenantKey,
      routeKey,
      120,
      60,
    );
    if (!allowed) {
      throw new HttpException(
        'Too many requests for tenant rate limit',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
