import type { z } from 'zod';
import {
  AI_COOLDOWN_MINUTES,
  DEFAULT_AI_ROUTING,
  type AiProviderName,
  type AiTaskType,
} from '@/constants/ai';
import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import { DEFAULT_AI_TASK_CONFIGS, type AiTaskRoutingConfig } from '@/constants/system';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { getRedis } from '@/lib/redis';
import { maskSecret } from '@/lib/utils';
import { AiUsageModel, SettingsModel } from '@/models';
import { callGemini } from '@/lib/ai/gemini';
import { callGrok } from '@/lib/ai/grok';
import { callNvidia } from '@/lib/ai/nvidia';
import {
  acquireKey,
  getProviderKeys,
  markKeyCooldown,
  markKeyDead,
  resetKeyCooldown,
} from '@/lib/ai/keyPool';
import {
  ProviderQuotaError,
  type AiGenerateOptions,
  type AiGenerateResult,
  type ProviderCallInput,
  type ProviderCallOutput,
} from '@/lib/ai/types';

interface CachedRoutingPayload {
  cooldownMinutes: number;
  tasks: Record<AiTaskType, AiTaskRoutingConfig>;
}

/**
 * Extracts the primary JSON object or array block from raw LLM output, stripping markdown
 * fences and surrounding explanatory prose.
 */
export function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  const startCandidates = [firstBrace, firstBracket].filter((i) => i >= 0);
  if (startCandidates.length === 0) return trimmed;
  const start = Math.min(...startCandidates);
  const isArray = trimmed[start] === '[';
  const end = trimmed.lastIndexOf(isArray ? ']' : '}');
  return end > start ? trimmed.slice(start, end + 1) : trimmed.slice(start);
}

/**
 * Deterministically repairs common LLM JSON formatting glitches (smart quotes, single-line
 * JS comments, trailing commas, and unclosed trailing brackets/braces) before resorting to
 * a second LLM repair call.
 */
export function repairJsonString(raw: string): string {
  let candidate = extractJsonBlock(raw)
    .replace(/^\uFEFF/, '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  // Strip // line comments that appear outside string literals
  candidate = candidate.replace(/^\s*\/\/.*$/gm, '');
  // Remove trailing commas before closing } or ]
  candidate = candidate.replace(/,\s*([}\]])/g, '$1').trim();

  // Balance unclosed braces/brackets if output was truncated at max_tokens
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if ((ch === '}' || ch === ']') && stack[stack.length - 1] === ch) {
      stack.pop();
    }
  }

  if (inString) {
    candidate += '"';
  }
  if (stack.length > 0) {
    candidate = candidate.replace(/,\s*$/, '') + stack.reverse().join('');
  }

  return candidate;
}

async function dispatchToProvider(
  provider: AiProviderName,
  input: ProviderCallInput,
): Promise<ProviderCallOutput> {
  switch (provider) {
    case 'gemini':
      return callGemini(input);
    case 'grok':
      return callGrok(input);
    case 'nvidia':
      return callNvidia(input);
  }
}

/**
 * Invalidates the Redis-cached AI routing configuration after admin updates.
 */
export async function invalidateAiRoutingCache(): Promise<void> {
  try {
    await getRedis().del(CACHE_KEYS.aiRoutingConfig());
  } catch (err) {
    logger.warn('Failed to invalidate AI routing cache', { error: err });
  }
}

async function loadAllRoutingConfigs(): Promise<CachedRoutingPayload> {
  const redis = getRedis();
  try {
    const cached = await redis.get<CachedRoutingPayload>(CACHE_KEYS.aiRoutingConfig());
    if (cached && cached.tasks) {
      return cached;
    }
  } catch {
    // Continue to DB fallback if Redis read fails
  }

  const fallback: CachedRoutingPayload = {
    cooldownMinutes: AI_COOLDOWN_MINUTES,
    tasks: { ...DEFAULT_AI_TASK_CONFIGS },
  };

  if (!isDatabaseConfigured()) {
    return fallback;
  }

  try {
    await connectDB();
    const settings = await SettingsModel.findOne({ singletonKey: 'global' }).lean();
    const mergedTasks = { ...DEFAULT_AI_TASK_CONFIGS };
    const storedConfigs = settings?.aiTaskConfigs;
    const storedLegacy = settings?.aiRouting;

    for (const taskKey of Object.keys(DEFAULT_AI_TASK_CONFIGS) as AiTaskType[]) {
      const configured = storedConfigs?.[taskKey];
      const legacyChain = storedLegacy?.[taskKey];
      const base = DEFAULT_AI_TASK_CONFIGS[taskKey];
      mergedTasks[taskKey] = {
        providers:
          Array.isArray(configured?.providers) && configured.providers.length > 0
            ? configured.providers
            : Array.isArray(legacyChain) && legacyChain.length > 0
              ? legacyChain
              : DEFAULT_AI_ROUTING[taskKey],
        modelOverride: configured?.modelOverride ?? base.modelOverride,
        temperature:
          typeof configured?.temperature === 'number' ? configured.temperature : base.temperature,
        maxTokens:
          typeof configured?.maxTokens === 'number' ? configured.maxTokens : base.maxTokens,
      };
    }

    const payload: CachedRoutingPayload = {
      cooldownMinutes: settings?.aiCooldownMinutes ?? AI_COOLDOWN_MINUTES,
      tasks: mergedTasks,
    };

    await redis.set(CACHE_KEYS.aiRoutingConfig(), payload, {
      ex: CACHE_TTL.SETTINGS_SECONDS,
    });
    return payload;
  } catch (err) {
    logger.warn('Failed to load AI routing from Settings, using default chain', { error: err });
    return fallback;
  }
}

async function loadRoutingConfig(task: AiTaskType): Promise<{
  chain: AiProviderName[];
  cooldownMinutes: number;
  modelOverride: string;
  temperature: number;
  maxTokens: number;
}> {
  const all = await loadAllRoutingConfigs();
  const cfg = all.tasks[task] ?? DEFAULT_AI_TASK_CONFIGS[task];
  return {
    chain: cfg.providers.length > 0 ? cfg.providers : DEFAULT_AI_ROUTING[task],
    cooldownMinutes: all.cooldownMinutes,
    modelOverride: cfg.modelOverride,
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
  };
}

async function logUsage(entry: {
  task: AiTaskType;
  provider: AiProviderName;
  maskedKeyId: string;
  modelName: string;
  success: boolean;
  latencyMs: number;
  tokens?: number;
  error?: string;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await connectDB();
    await AiUsageModel.create(entry);
  } catch (err) {
    logger.warn('Failed to persist AiUsage telemetry', { error: err });
  }
}

/**
 * Tests a single configured environment API key with a minimal prompt and records telemetry.
 */
export async function testSpecificProviderKey(
  provider: AiProviderName,
  keyIndex: number,
): Promise<{
  ok: boolean;
  provider: AiProviderName;
  maskedKeyId: string;
  modelName: string;
  latencyMs: number;
  replyPreview: string;
  error: string | null;
}> {
  const keys = getProviderKeys(provider);
  const rawKey = keys[keyIndex];
  if (!rawKey) {
    throw AppError.validation(`No environment key configured for ${provider} slot #${keyIndex + 1}.`);
  }

  const maskedKeyId = maskSecret(provider, keyIndex, rawKey);
  const startedAt = Date.now();
  try {
    const output = await dispatchToProvider(provider, {
      apiKey: rawKey,
      prompt: 'Reply with exactly the single word OK.',
      temperature: 0,
      maxTokens: 24,
    });
    const latencyMs = Date.now() - startedAt;
    await resetKeyCooldown(provider, keyIndex);
    await logUsage({
      task: 'content-suggest',
      provider,
      maskedKeyId,
      modelName: output.modelName,
      success: true,
      latencyMs,
      tokens: output.tokens,
    });
    return {
      ok: true,
      provider,
      maskedKeyId,
      modelName: output.modelName,
      latencyMs,
      replyPreview: output.text.slice(0, 120),
      error: null,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : String(err);
    await logUsage({
      task: 'content-suggest',
      provider,
      maskedKeyId,
      modelName: provider,
      success: false,
      latencyMs,
      error: message.slice(0, 400),
    });
    if (err instanceof ProviderQuotaError) {
      if (err.isDeadKey) {
        await markKeyDead(provider, keyIndex);
      } else {
        await markKeyCooldown(provider, keyIndex, AI_COOLDOWN_MINUTES);
      }
    }
    return {
      ok: false,
      provider,
      maskedKeyId,
      modelName: provider,
      latencyMs,
      replyPreview: '',
      error: message.slice(0, 300),
    };
  }
}

/**
 * Unified AI generation router with multi-provider fallback, Redis-cached task routing,
 * Redis key-pool rotation, Zod-validated JSON extraction with single-pass repair retry, and AiUsage logging.
 */
export async function generate<TSchema extends z.ZodTypeAny | undefined = undefined>(
  options: AiGenerateOptions<TSchema>,
): Promise<AiGenerateResult<TSchema extends z.ZodTypeAny ? z.infer<TSchema> : undefined>> {
  const routing = await loadRoutingConfig(options.task);
  const { chain, cooldownMinutes } = routing;
  const effectiveTemperature =
    typeof options.temperature === 'number' ? options.temperature : routing.temperature;
  const effectiveMaxTokens =
    typeof options.maxTokens === 'number' ? options.maxTokens : routing.maxTokens;
  const effectiveModelOverride = options.modelOverride ?? routing.modelOverride;
  const errors: string[] = [];

  for (const provider of chain) {
    const totalKeys = getProviderKeys(provider).length;
    if (totalKeys === 0) {
      errors.push(`${provider}: no API keys configured`);
      continue;
    }

    for (let keyAttempt = 0; keyAttempt < totalKeys; keyAttempt += 1) {
      const selected = await acquireKey(provider);
      if (!selected) {
        errors.push(`${provider}: all keys on cooldown or disabled`);
        break;
      }

      const startedAt = Date.now();
      try {
        const promptText = options.json
          ? `${options.prompt}\n\nReturn ONLY valid JSON with no markdown code fences or prose.`
          : options.prompt;

        const output = await dispatchToProvider(provider, {
          apiKey: selected.key,
          system: options.system,
          prompt: promptText,
          expectJson: Boolean(options.json),
          temperature: effectiveTemperature,
          maxTokens: effectiveMaxTokens,
          modelOverride: provider === chain[0] ? effectiveModelOverride : undefined,
        });

        let parsedData: unknown;
        let totalTokens = output.tokens;

        if (options.json) {
          const firstTry = validateJsonWithSchema(output.text, options.json);
          if (firstTry.ok) {
            parsedData = firstTry.data;
          } else {
            const repairPrompt = [
              'Your previous JSON response failed schema validation.',
              `Validation errors: ${firstTry.error}`,
              `Previous output:\n${output.text}`,
              'Return ONLY a corrected, strictly valid JSON object matching the required schema.',
            ].join('\n\n');

            const repaired = await dispatchToProvider(provider, {
              apiKey: selected.key,
              system: options.system,
              prompt: repairPrompt,
              expectJson: true,
              temperature: 0.1,
              maxTokens: effectiveMaxTokens,
              modelOverride: provider === chain[0] ? effectiveModelOverride : undefined,
            });
            if (typeof repaired.tokens === 'number') {
              totalTokens = (totalTokens ?? 0) + repaired.tokens;
            }
            const secondTry = validateJsonWithSchema(repaired.text, options.json);
            if (!secondTry.ok) {
              throw new Error(`JSON validation failed after repair: ${secondTry.error}`);
            }
            parsedData = secondTry.data;
          }
        }

        const latencyMs = Date.now() - startedAt;
        await logUsage({
          task: options.task,
          provider,
          maskedKeyId: selected.maskedId,
          modelName: output.modelName,
          success: true,
          latencyMs,
          tokens: totalTokens,
        });

        return {
          ...(options.json
            ? { data: parsedData as TSchema extends z.ZodTypeAny ? z.infer<TSchema> : undefined }
            : { text: output.text }),
          provider,
          keyIndex: selected.maskedId,
          modelName: output.modelName,
          tokens: totalTokens,
          latencyMs,
        };
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${provider}(${selected.maskedId}): ${message}`);

        await logUsage({
          task: options.task,
          provider,
          maskedKeyId: selected.maskedId,
          modelName: provider,
          success: false,
          latencyMs,
          error: message.slice(0, 400),
        });

        if (err instanceof ProviderQuotaError) {
          if (err.isDeadKey) {
            await markKeyDead(provider, selected.index);
          } else {
            await markKeyCooldown(provider, selected.index, cooldownMinutes);
          }
          continue;
        }

        break;
      }
    }
  }

  throw new AppError(
    ERROR_CODES.AI_PROVIDER_ERROR,
    `All configured AI providers failed: ${errors.join(' | ')}`,
    502,
  );
}

/**
 * Parses and validates raw LLM output against a Zod schema, automatically attempting
 * deterministic JSON syntax repair if direct parsing fails.
 */
export function validateJsonWithSchema<TSchema extends z.ZodTypeAny>(
  rawText: string,
  schema: TSchema,
): { ok: true; data: z.infer<TSchema> } | { ok: false; error: string } {
  const cleaned = extractJsonBlock(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    try {
      parsed = JSON.parse(repairJsonString(rawText));
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const msg = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: msg };
  }
  return { ok: true, data: result.data };
}
