import { GoogleGenAI } from '@google/genai';
import type { z } from 'zod';
import { getEnv } from '@/config/env';
import type { AiProviderName, AiTaskType } from '@/constants/ai';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export interface AiGenerateOptions<TSchema extends z.ZodTypeAny | undefined = undefined> {
  task: AiTaskType;
  system?: string;
  prompt: string;
  json?: TSchema;
  temperature?: number;
}

export interface AiGenerateResult<TData = undefined> {
  text?: string;
  data?: TData;
  provider: AiProviderName;
  modelName: string;
  latencyMs: number;
  keyIndex?: string;
  tokens?: number;
}

export interface GroundedSourceLink {
  title: string;
  url: string;
}

export interface GroundedSearchResult {
  text: string;
  sources: GroundedSourceLink[];
  modelName: string;
  latencyMs: number;
}

function getGeminiClient(): GoogleGenAI {
  const { GEMINI_API_KEY } = getEnv();
  if (!GEMINI_API_KEY) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'GEMINI_API_KEY is not configured in server secrets.',
      503,
    );
  }

  return new GoogleGenAI({
    apiKey: GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstObj = raw.indexOf('{');
  const firstArr = raw.indexOf('[');
  const start =
    firstObj === -1
      ? firstArr
      : firstArr === -1
        ? firstObj
        : Math.min(firstObj, firstArr);
  const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
  if (start !== -1 && end > start) {
    return raw.slice(start, end + 1);
  }
  return raw.trim();
}

/**
 * Generates structured or text AI output via server-side Gemini SDK (@google/genai)
 * using gemini-4-hydrogen.
 */
export async function generate<TSchema extends z.ZodTypeAny | undefined = undefined>(
  options: AiGenerateOptions<TSchema>,
): Promise<AiGenerateResult<TSchema extends z.ZodTypeAny ? z.infer<TSchema> : undefined>> {
  const ai = getGeminiClient();
  const startedAt = Date.now();
  const modelName = DEFAULT_GEMINI_MODEL;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: options.prompt,
    config: {
      systemInstruction: options.system,
      ...(options.json ? { responseMimeType: 'application/json' } : {}),
    },
  });

  const text = (response.text ?? '').trim();
  const latencyMs = Date.now() - startedAt;

  if (options.json) {
    const parsedJson: unknown = JSON.parse(extractJsonBlock(text));
    const validated = options.json.parse(parsedJson);
    return {
      text,
      data: validated,
      provider: 'gemini',
      modelName,
      latencyMs,
    };
  }

  return {
    text,
    data: undefined as TSchema extends z.ZodTypeAny ? z.infer<TSchema> : undefined,
    provider: 'gemini',
    modelName,
    latencyMs,
  };
}

/**
 * Runs a live Google Search-grounded Gemini query (no paid news API required)
 * and extracts verified grounding source URLs from groundingMetadata.
 */
export async function generateGroundedSearch(
  prompt: string,
  systemInstruction?: string,
): Promise<GroundedSearchResult> {
  const ai = getGeminiClient();
  const startedAt = Date.now();
  const modelName = DEFAULT_GEMINI_MODEL;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
  });

  const text = (response.text ?? '').trim();
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources: GroundedSourceLink[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        url: uri,
        title: typeof title === 'string' && title.trim() ? title.trim() : uri,
      });
    }
  }

  return {
    text,
    sources,
    modelName,
    latencyMs: Date.now() - startedAt,
  };
}
