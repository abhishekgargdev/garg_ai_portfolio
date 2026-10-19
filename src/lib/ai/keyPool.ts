import { getEnv, parseKeyList } from '@/config/env';
import type { AiProviderName } from '@/constants/ai';
import { CACHE_KEYS } from '@/constants/cache';
import { getRedis } from '@/lib/redis';
import { maskSecret } from '@/lib/utils';

export interface SelectedKey {
  key: string;
  index: number;
  maskedId: string;
}

const DEAD_KEY_TTL_SECONDS = 60 * 60 * 6; // 6 hours before re-probing a rejected key

/**
 * Returns all configured keys for a given AI provider.
 */
export function getProviderKeys(provider: AiProviderName): string[] {
  const env = getEnv();
  switch (provider) {
    case 'gemini':
      return parseKeyList(env.GEMINI_API_KEYS, env.GEMINI_API_KEY);
    case 'grok':
      return parseKeyList(env.GROK_API_KEYS);
    case 'nvidia':
      return parseKeyList(env.NVIDIA_API_KEY);
  }
}

/**
 * Selects the next healthy API key using round-robin via Redis while skipping keys
 * currently on cooldown or marked dead.
 */
export async function acquireKey(provider: AiProviderName): Promise<SelectedKey | null> {
  const keys = getProviderKeys(provider);
  if (keys.length === 0) {
    return null;
  }

  const redis = getRedis();
  const rrCounter = await redis.incr(CACHE_KEYS.aiKeyIndex(provider));
  const startIndex = (rrCounter - 1) % keys.length;

  for (let offset = 0; offset < keys.length; offset += 1) {
    const idx = (startIndex + offset) % keys.length;
    const [onCooldown, isDead] = await Promise.all([
      redis.get<string>(CACHE_KEYS.aiKeyCooldown(provider, idx)),
      redis.get<string>(CACHE_KEYS.aiKeyDead(provider, idx)),
    ]);

    if (!onCooldown && !isDead) {
      const rawKey = keys[idx];
      return {
        key: rawKey,
        index: idx,
        maskedId: maskSecret(provider, idx, rawKey),
      };
    }
  }

  return null;
}

/**
 * Places a key on temporary Redis cooldown (e.g. after 429 or quota exhaustion).
 */
export async function markKeyCooldown(
  provider: AiProviderName,
  keyIndex: number,
  cooldownMinutes: number,
): Promise<void> {
  const redis = getRedis();
  const ttlSec = Math.max(60, cooldownMinutes * 60);
  const untilIso = new Date(Date.now() + ttlSec * 1000).toISOString();
  await redis.set(CACHE_KEYS.aiKeyCooldown(provider, keyIndex), untilIso, {
    ex: ttlSec,
  });
}

/**
 * Marks a key as dead/invalid in Redis so subsequent requests skip it.
 */
export async function markKeyDead(provider: AiProviderName, keyIndex: number): Promise<void> {
  const redis = getRedis();
  await redis.set(CACHE_KEYS.aiKeyDead(provider, keyIndex), new Date().toISOString(), {
    ex: DEAD_KEY_TTL_SECONDS,
  });
}

/**
 * Clears both cooldown and dead-key flags in Redis for a single provider key slot.
 */
export async function resetKeyCooldown(provider: AiProviderName, keyIndex: number): Promise<void> {
  const redis = getRedis();
  await Promise.all([
    redis.del(CACHE_KEYS.aiKeyCooldown(provider, keyIndex)),
    redis.del(CACHE_KEYS.aiKeyDead(provider, keyIndex)),
  ]);
}

/**
 * Clears all cooldown and dead-key flags across every configured provider key.
 */
export async function resetAllProviderCooldowns(providers: readonly AiProviderName[]): Promise<number> {
  let cleared = 0;
  for (const provider of providers) {
    const keys = getProviderKeys(provider);
    for (let idx = 0; idx < keys.length; idx += 1) {
      await resetKeyCooldown(provider, idx);
      cleared += 1;
    }
  }
  return cleared;
}

export interface KeyPoolSlotSnapshot {
  provider: AiProviderName;
  keyIndex: number;
  maskedId: string;
  configured: boolean;
  health: 'healthy' | 'cooldown' | 'failing' | 'unconfigured';
  cooldownUntil: string | null;
  cooldownUntilLabel: string | null;
}

/**
 * Returns masked key status (last 4 chars only) and Redis cooldown/dead state.
 * Full API keys are never returned to callers or UI layers.
 */
export async function getKeyPoolSnapshot(
  provider: AiProviderName,
  expectedSlots: number,
): Promise<KeyPoolSlotSnapshot[]> {
  const keys = getProviderKeys(provider);
  const redis = getRedis();
  const totalSlots = Math.max(keys.length, expectedSlots);
  const slots: KeyPoolSlotSnapshot[] = [];

  for (let idx = 0; idx < totalSlots; idx += 1) {
    const rawKey = keys[idx];
    if (!rawKey) {
      slots.push({
        provider,
        keyIndex: idx,
        maskedId: `${provider}#${idx + 1} (not set)`,
        configured: false,
        health: 'unconfigured',
        cooldownUntil: null,
        cooldownUntilLabel: null,
      });
      continue;
    }

    const [cooldownVal, deadVal, ttlSec] = await Promise.all([
      redis.get<string>(CACHE_KEYS.aiKeyCooldown(provider, idx)),
      redis.get<string>(CACHE_KEYS.aiKeyDead(provider, idx)),
      redis.ttl(CACHE_KEYS.aiKeyCooldown(provider, idx)),
    ]);

    let health: 'healthy' | 'cooldown' | 'failing' = 'healthy';
    let cooldownUntil: string | null = null;
    let cooldownUntilLabel: string | null = null;

    if (deadVal) {
      health = 'failing';
    } else if (cooldownVal) {
      health = 'cooldown';
      const parsedDate =
        cooldownVal !== '1' && !Number.isNaN(Date.parse(cooldownVal))
          ? new Date(cooldownVal)
          : new Date(Date.now() + Math.max(60, ttlSec) * 1000);
      cooldownUntil = parsedDate.toISOString();
      cooldownUntilLabel = parsedDate.toISOString().slice(11, 16);
    }

    slots.push({
      provider,
      keyIndex: idx,
      maskedId: maskSecret(provider, idx, rawKey),
      configured: true,
      health,
      cooldownUntil,
      cooldownUntilLabel,
    });
  }

  return slots;
}
