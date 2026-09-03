import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { getRedis } from '@/lib/redis';

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();

export function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

/**
 * Produces a salted SHA-256 hash of an IP or identifier so raw IPs are never stored.
 */
export function hashIdentifier(raw: string): string {
  const salt = getEnv().JWT_SECRET || 'ag-portfolio-salt';
  return crypto.createHash('sha256').update(`${salt}:${raw}`).digest('hex').slice(0, 32);
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInSeconds: number;
}

/**
 * Enforces a fixed-window rate limit using Upstash Redis with an in-memory fallback.
 */
export async function checkRateLimit(
  namespace: string,
  identifier: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const key = `rl:${namespace}:${hashIdentifier(identifier)}`;
  const redis = getRedis();

  if (redis) {
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }
      const ttl = await redis.ttl(key);
      const resetInSeconds = ttl > 0 ? ttl : windowSeconds;
      return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
        resetInSeconds,
      };
    } catch {
      // Fallback to in-memory limiter if Redis is temporarily unreachable
    }
  }

  const now = Date.now();
  const existing = memoryBuckets.get(key);
  if (!existing || existing.expiresAt <= now) {
    memoryBuckets.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetInSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const resetInSeconds = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
  return {
    allowed: existing.count <= maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
    resetInSeconds,
  };
}
