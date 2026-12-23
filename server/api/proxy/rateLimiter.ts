import type { Redis } from 'ioredis';

export interface RateLimiter {
  consume(userId: string, limitPerMinute: number): Promise<boolean>;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  async consume(userId: string, limitPerMinute: number): Promise<boolean> {
    if (limitPerMinute <= 0) return false;
    const now = Date.now();
    const cur = this.windows.get(userId);
    if (!cur || cur.resetAt <= now) {
      this.windows.set(userId, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (cur.count >= limitPerMinute) return false;
    cur.count += 1;
    return true;
  }
}

const ATOMIC_INCR_EXPIRE_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
else
  local ttl = redis.call('PTTL', KEYS[1])
  if ttl < 0 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
  end
end
if current > tonumber(ARGV[2]) then
  return 0
end
return 1
`;

export interface RedisRateLimiterOptions {
  keyPrefix?: string;
  windowMs?: number;
}

/**
 * Atomic Redis-backed fixed-window rate limiter using INCR + PEXPIRE via Lua.
 * Limits survive server restarts and are shared across API instances.
 */
export class RedisRateLimiter implements RateLimiter {
  private readonly keyPrefix: string;
  private readonly windowMs: number;

  constructor(
    private readonly redis: Redis,
    options: RedisRateLimiterOptions = {},
  ) {
    this.keyPrefix = options.keyPrefix ?? 'cactusclaw:proxy:rl:';
    this.windowMs = options.windowMs ?? 60_000;
  }

  async consume(userId: string, limitPerMinute: number): Promise<boolean> {
    if (limitPerMinute <= 0) return false;
    const key = `${this.keyPrefix}${userId}`;
    const allowed = await this.redis.eval(
      ATOMIC_INCR_EXPIRE_LUA,
      1,
      key,
      String(this.windowMs),
      String(limitPerMinute),
    );
    return Number(allowed) === 1;
  }
}
