import { getRedis } from '@/lib/redis';
import { logger } from '@/lib/logger';

const TAG_SET_PREFIX = 'cache:tag:';

export interface CacheResult<T> {
  value: T;
  cached: boolean;
}

/**
 * Reads a cached value from Redis or computes, stores (with TTL), and optionally tags it.
 * Fails open to `fn()` if Redis encounters a transient network error.
 */
export async function getOrSet<T>(
  key: string,
  ttlSeconds: number,
  fn: () => Promise<T>,
  tags: string[] = [],
): Promise<CacheResult<T>> {
  const redis = getRedis();

  try {
    const hit = await redis.get<T>(key);
    if (hit !== null && hit !== undefined) {
      return { value: hit, cached: true };
    }
  } catch (err) {
    logger.warn('Cache read failed, falling back to origin', { key, error: err });
  }

  const fresh = await fn();

  try {
    await redis.set(key, fresh, { ex: ttlSeconds });
    for (const tag of tags) {
      await redis.sadd(`${TAG_SET_PREFIX}${tag}`, key);
    }
  } catch (err) {
    logger.warn('Cache write failed', { key, error: err });
  }

  return { value: fresh, cached: false };
}

/**
 * Invalidates all cache entries matching a tag or key prefix.
 */
export async function invalidate(tagOrPrefix: string): Promise<void> {
  const redis = getRedis();

  try {
    const tagKey = `${TAG_SET_PREFIX}${tagOrPrefix}`;
    const taggedKeys = await redis.smembers(tagKey);
    const prefixKeys = await redis.keys(`${tagOrPrefix}*`);
    const allKeys = Array.from(new Set([...taggedKeys, ...prefixKeys, tagOrPrefix]));

    if (allKeys.length > 0) {
      await redis.del(...allKeys);
    }
    if (taggedKeys.length > 0) {
      await redis.del(tagKey);
    }
  } catch (err) {
    logger.warn('Cache invalidation failed', { tagOrPrefix, error: err });
  }
}
