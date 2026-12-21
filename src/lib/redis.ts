import { Redis } from '@upstash/redis';
import { getEnv } from '@/config/env';

interface MemoryEntry {
  value: unknown;
  expiresAt: number | null;
}

/**
 * Minimal in-memory Redis fallback used only when UPSTASH_REDIS_REST_* env vars are absent.
 */
function createInMemoryRedisFallback(): Redis {
  const kv = new Map<string, MemoryEntry>();
  const sets = new Map<string, Set<string>>();

  const isExpired = (entry: MemoryEntry | undefined): boolean =>
    Boolean(entry?.expiresAt && Date.now() > entry.expiresAt);

  const getAlive = (key: string): MemoryEntry | undefined => {
    const entry = kv.get(key);
    if (!entry) return undefined;
    if (isExpired(entry)) {
      kv.delete(key);
      return undefined;
    }
    return entry;
  };

  const fallback = {
    async ping(): Promise<'PONG'> {
      return 'PONG';
    },
    async get<T = unknown>(key: string): Promise<T | null> {
      const entry = getAlive(key);
      return entry ? (entry.value as T) : null;
    },
    async set(
      key: string,
      value: unknown,
      opts?: { ex?: number; px?: number; nx?: boolean },
    ): Promise<'OK' | null> {
      if (opts?.nx && getAlive(key) !== undefined) {
        return null;
      }
      const ttlMs = opts?.px ?? (opts?.ex ? opts.ex * 1000 : null);
      kv.set(key, { value, expiresAt: ttlMs ? Date.now() + ttlMs : null });
      return 'OK';
    },
    async del(...keys: string[]): Promise<number> {
      let removed = 0;
      for (const k of keys) {
        if (kv.delete(k)) removed += 1;
        if (sets.delete(k)) removed += 1;
      }
      return removed;
    },
    async incr(key: string): Promise<number> {
      const entry = getAlive(key);
      const current = typeof entry?.value === 'number' ? entry.value : Number(entry?.value ?? 0);
      const next = (Number.isFinite(current) ? current : 0) + 1;
      kv.set(key, { value: next, expiresAt: entry?.expiresAt ?? null });
      return next;
    },
    async expire(key: string, seconds: number): Promise<number> {
      const entry = getAlive(key);
      if (!entry) return 0;
      entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    },
    async ttl(key: string): Promise<number> {
      const entry = getAlive(key);
      if (!entry) return -2;
      if (!entry.expiresAt) return -1;
      return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
    },
    async sadd(key: string, ...members: string[]): Promise<number> {
      const set = sets.get(key) ?? new Set<string>();
      let added = 0;
      for (const m of members) {
        if (!set.has(m)) {
          set.add(m);
          added += 1;
        }
      }
      sets.set(key, set);
      return added;
    },
    async smembers(key: string): Promise<string[]> {
      return Array.from(sets.get(key) ?? []);
    },
    async keys(pattern: string): Promise<string[]> {
      const regex = new RegExp(
        `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`,
      );
      const matched: string[] = [];
      for (const key of kv.keys()) {
        if (getAlive(key) && regex.test(key)) matched.push(key);
      }
      return matched;
    },
  };

  return fallback as unknown as Redis;
}

const globalForRedis = globalThis as unknown as {
  __agRedisClient?: Redis;
};

export function getRedis(): Redis {
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getEnv();
  if (!globalForRedis.__agRedisClient) {
    if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
      globalForRedis.__agRedisClient = new Redis({
        url: UPSTASH_REDIS_REST_URL,
        token: UPSTASH_REDIS_REST_TOKEN,
      });
    } else {
      globalForRedis.__agRedisClient = createInMemoryRedisFallback();
    }
  }
  return globalForRedis.__agRedisClient;
}

export function isRedisConfigured(): boolean {
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getEnv();
  return Boolean(UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN);
}
