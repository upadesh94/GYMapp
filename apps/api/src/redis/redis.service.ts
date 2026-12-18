import { Injectable, OnModuleDestroy } from '@nestjs/common';
import * as crypto from 'crypto';
import Redis from 'ioredis';

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor() {
    const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== 'end') {
      await this.client.quit();
    }
  }

  /**
   * Sliding-window per-tenant rate limit check.
   */
  async checkRateLimit(
    tenantId: string,
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<boolean> {
    const redisKey = `ratelimit:${tenantId}:${key}`;
    const count = await this.client.incr(redisKey);
    if (count === 1) {
      await this.client.expire(redisKey, windowSeconds);
    }
    return count <= limit;
  }

  /**
   * Acquires a distributed lock via SET NX PX with exponential-ish jitter retries,
   * executes `fn`, and releases the lock atomically using a Lua owner check.
   */
  async withLock<T>(
    lockKey: string,
    ttlMs: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    const token = crypto.randomUUID();
    const maxAttempts = 40;

    let acquired = false;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const res = await this.client.set(lockKey, token, 'PX', ttlMs, 'NX');
      if (res === 'OK') {
        acquired = true;
        break;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 15 + Math.floor(Math.random() * 25)),
      );
    }

    if (!acquired) {
      throw new Error(`Could not acquire distributed lock for ${lockKey}`);
    }

    try {
      return await fn();
    } finally {
      await this.client.eval(RELEASE_LOCK_LUA, 1, lockKey, token);
    }
  }

  /**
   * Publishes live class capacity updates for WebSocket/SSE fan-out.
   */
  async publishCapacityUpdate(
    tenantId: string,
    payload: {
      locationId: string;
      scheduleId: string;
      availableSpots: number;
      waitlistCount: number;
    },
  ): Promise<void> {
    await this.client.publish(
      `class-capacity:${tenantId}`,
      JSON.stringify(payload),
    );
  }
}
