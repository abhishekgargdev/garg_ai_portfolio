import { CACHE_KEYS } from '@/constants/cache';
import { getRedis } from '@/lib/redis';

/**
 * Invalidates all cached Activity Calendar queries by atomically bumping the Redis version counter.
 * Kept in a standalone module to avoid circular imports between calendar.service and other services.
 */
export async function invalidateCalendarCache(): Promise<void> {
  try {
    const redis = getRedis();
    await redis.incr(CACHE_KEYS.calendarVersion());
  } catch {
    // Non-fatal: cache entries expire automatically after 60 seconds
  }
}
