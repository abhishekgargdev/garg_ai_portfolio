import { GoogleGenAI } from '@google/genai';
import { getEnv } from '@/config/env';
import { AI_COOLDOWN_MINUTES } from '@/constants/ai';
import {
  NEWS_CATEGORY_DEFINITIONS,
  type NewsCategory,
} from '@/constants/news';
import {
  acquireKey,
  getProviderKeys,
  markKeyCooldown,
  markKeyDead,
} from '@/lib/ai/keyPool';
import { logger } from '@/lib/logger';
import { newsAiArraySchema } from '@/lib/validators/news';
import type { NewsAiItem } from '@/types/news';

export interface GroundingChunkRef {
  uri: string;
  title: string;
}

export interface GroundedSearchCallResult {
  items: NewsAiItem[];
  webSearchQueries: string[];
  groundingChunks: GroundingChunkRef[];
  providerLabel: string;
  modelName: string;
  rateLimited: boolean;
  error?: string;
}

export interface GroundedNewsPromptInput {
  category: NewsCategory;
  maxItems: number;
  maxAgeDays: number;
  regions: string[];
  keywords: string[];
  companyNames?: string[];
}

export interface GeminiGroundedCaller {
  (params: {
    apiKey: string;
    modelName: string;
    prompt: string;
  }): Promise<{
    text: string;
    webSearchQueries: string[];
    groundingChunks: GroundingChunkRef[];
  }>;
}

export class GroundedRateLimitError extends Error {
  readonly status: number;
  readonly isDeadKey: boolean;

  constructor(message: string, status: number, isDeadKey = false) {
    super(message);
    this.name = 'GroundedRateLimitError';
    this.status = status;
    this.isDeadKey = isDeadKey;
  }
}

function extractJsonArrayText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

/**
 * Builds the strict grounded-search prompt requiring real clickable search-result URLs.
 */
export function buildGroundedNewsPrompt(input: GroundedNewsPromptInput): string {
  const def = NEWS_CATEGORY_DEFINITIONS[input.category];
  const regionPart = input.regions.length > 0 ? input.regions.join(', ') : 'India, Global';
  const combinedKeywords =
    input.category === 'target-companies' && input.companyNames && input.companyNames.length > 0
      ? `Companies: ${input.companyNames.join(', ')} (engineering blog, product launches, funding, hiring)`
      : [...def.defaultKeywords, ...input.keywords.slice(0, 6)].join(', ');

  return [
    `Find up to ${input.maxItems} genuine, recent (last ${input.maxAgeDays} days) news items for: ${def.label} (${regionPart}; focus keywords: ${combinedKeywords}).`,
    'Only include stories that have a real, clickable source URL from your search results.',
    'For each item return JSON array elements with exact fields: { "title": string, "summary": string (<= 60 words), "sourceName": string, "sourceUrl": string (must start with http:// or https://), "publishedAt": string (ISO-8601 date or null), "whyItMatters": string (1 sentence for a Senior AI & Full Stack Engineer), "postAngle": string (1 sentence LinkedIn take) }.',
    'Do NOT invent stories, dates, metrics, or URLs. If fewer than ' +
      `${input.maxItems} real stories exist, return fewer.`,
    'Return ONLY a valid JSON array with no surrounding markdown or commentary.',
  ].join('\n');
}

async function defaultGeminiGroundedCall(params: {
  apiKey: string;
  modelName: string;
  prompt: string;
}): Promise<{
  text: string;
  webSearchQueries: string[];
  groundingChunks: GroundingChunkRef[];
}> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const response = await ai.models.generateContent({
      model: params.modelName,
      contents: params.prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = (response.text ?? '').trim();
    const metadata = response.candidates?.[0]?.groundingMetadata;
    const webSearchQueries = Array.isArray(metadata?.webSearchQueries)
      ? metadata.webSearchQueries.filter((q): q is string => typeof q === 'string' && q.length > 0)
      : [];

    const groundingChunks: GroundingChunkRef[] = [];
    if (Array.isArray(metadata?.groundingChunks)) {
      for (const chunk of metadata.groundingChunks) {
        const uri = chunk?.web?.uri;
        const title = chunk?.web?.title;
        if (typeof uri === 'string' && (uri.startsWith('https://') || uri.startsWith('http://'))) {
          groundingChunks.push({
            uri,
            title: typeof title === 'string' ? title : '',
          });
        }
      }
    }

    return { text, webSearchQueries, groundingChunks };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 0;

    if (
      status === 429 ||
      message.includes('429') ||
      message.includes('RESOURCE_EXHAUSTED') ||
      message.toLowerCase().includes('quota')
    ) {
      throw new GroundedRateLimitError(message, 429, false);
    }

    if (
      status === 401 ||
      status === 403 ||
      message.includes('API_KEY_INVALID') ||
      message.includes('PERMISSION_DENIED')
    ) {
      throw new GroundedRateLimitError(message, status || 401, true);
    }

    throw err;
  }
}

function parseGroundedJson(
  rawText: string,
): { ok: true; items: NewsAiItem[] } | { ok: false; error: string } {
  try {
    const cleaned = extractJsonArrayText(rawText);
    const parsed: unknown = JSON.parse(cleaned);
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          'items' in parsed &&
          Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;

    if (!arr) {
      return { ok: false, error: 'Response JSON is not an array of news items' };
    }

    // Discard individual items missing a valid http(s) URL before schema validation
    const validItems: NewsAiItem[] = [];
    const schemaErrors: string[] = [];

    for (let idx = 0; idx < arr.length; idx += 1) {
      const candidate = arr[idx];
      if (
        typeof candidate === 'object' &&
        candidate !== null &&
        (!('sourceUrl' in candidate) ||
          typeof (candidate as { sourceUrl?: unknown }).sourceUrl !== 'string' ||
          !(
            (candidate as { sourceUrl: string }).sourceUrl.trim().startsWith('https://') ||
            (candidate as { sourceUrl: string }).sourceUrl.trim().startsWith('http://')
          ))
      ) {
        // Strictly discard items without a valid http(s) sourceUrl
        continue;
      }

      const checked = newsAiArraySchema.element.safeParse(candidate);
      if (checked.success) {
        validItems.push(checked.data);
      } else {
        schemaErrors.push(
          `item[${idx}]: ${checked.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`,
        );
      }
    }

    if (validItems.length === 0 && arr.length > 0 && schemaErrors.length > 0) {
      return { ok: false, error: schemaErrors.join(' | ') };
    }

    return { ok: true, items: validItems };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON',
    };
  }
}

/**
 * Layer 1 Primary News Provider: fetches recent, sourced news items via Gemini with
 * Google Search grounding, rotating keys via keyPool.ts and repairing invalid JSON once.
 */
export async function fetchGeminiGroundedNews(
  input: GroundedNewsPromptInput,
  deps?: {
    caller?: GeminiGroundedCaller;
    cooldownMinutes?: number;
  },
): Promise<GroundedSearchCallResult> {
  const { GEMINI_MODEL } = getEnv();
  const modelName = GEMINI_MODEL || 'gemini-4-hydrogen';
  const caller = deps?.caller ?? defaultGeminiGroundedCall;
  const cooldownMinutes = deps?.cooldownMinutes ?? AI_COOLDOWN_MINUTES;

  const totalKeys = deps?.caller ? Math.max(1, getProviderKeys('gemini').length) : getProviderKeys('gemini').length;
  if (totalKeys === 0) {
    return {
      items: [],
      webSearchQueries: [],
      groundingChunks: [],
      providerLabel: 'gemini-grounded',
      modelName,
      rateLimited: false,
      error: 'No Gemini API keys configured',
    };
  }

  const prompt = buildGroundedNewsPrompt(input);
  let lastError = '';
  let sawRateLimit = false;

  for (let attempt = 0; attempt < totalKeys; attempt += 1) {
    const selected = deps?.caller
      ? (await acquireKey('gemini')) ?? { key: 'mock-key', index: 0, maskedId: 'gemini#0' }
      : await acquireKey('gemini');

    if (!selected) {
      sawRateLimit = true;
      lastError = 'All Gemini keys are currently on cooldown or disabled';
      break;
    }

    try {
      const firstResponse = await caller({
        apiKey: selected.key,
        modelName,
        prompt,
      });

      let parsed = parseGroundedJson(firstResponse.text);
      let webSearchQueries = firstResponse.webSearchQueries;
      let groundingChunks = firstResponse.groundingChunks;

      if (!parsed.ok) {
        const repairPrompt = [
          'Your previous response was not a valid JSON array matching the required news schema.',
          `Validation error: ${parsed.error}`,
          `Previous output:\n${firstResponse.text}`,
          'Return ONLY a valid JSON array of items with fields: title, summary (<= 60 words), sourceName, sourceUrl (valid http/https URL from your search results), publishedAt (ISO or null), whyItMatters, postAngle. Do NOT invent URLs.',
        ].join('\n\n');

        const repaired = await caller({
          apiKey: selected.key,
          modelName,
          prompt: repairPrompt,
        });

        parsed = parseGroundedJson(repaired.text);
        if (repaired.webSearchQueries.length > 0) {
          webSearchQueries = repaired.webSearchQueries;
        }
        if (repaired.groundingChunks.length > 0) {
          groundingChunks = repaired.groundingChunks;
        }
      }

      if (!parsed.ok) {
        lastError = `Grounded JSON parse failed: ${parsed.error}`;
        continue;
      }

      return {
        items: parsed.items.slice(0, input.maxItems),
        webSearchQueries,
        groundingChunks,
        providerLabel: `gemini-grounded (${modelName})`,
        modelName,
        rateLimited: false,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg;

      if (err instanceof GroundedRateLimitError) {
        sawRateLimit = true;
        if (!deps?.caller) {
          if (err.isDeadKey) {
            await markKeyDead('gemini', selected.index);
          } else {
            await markKeyCooldown('gemini', selected.index, cooldownMinutes);
          }
        }
        logger.warn('Gemini grounded search key rate-limited or invalid, rotating key', {
          category: input.category,
          maskedKey: selected.maskedId,
          status: err.status,
        });
        continue;
      }

      logger.warn('Gemini grounded search call failed', {
        category: input.category,
        error: msg,
      });
      break;
    }
  }

  return {
    items: [],
    webSearchQueries: [],
    groundingChunks: [],
    providerLabel: 'gemini-grounded',
    modelName,
    rateLimited: sawRateLimit,
    error: lastError || 'Gemini grounded search unavailable',
  };
}
