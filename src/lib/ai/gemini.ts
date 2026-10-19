import { GoogleGenAI } from '@google/genai';
import { getEnv } from '@/config/env';
import {
  ProviderQuotaError,
  type ProviderCallInput,
  type ProviderCallOutput,
} from '@/lib/ai/types';

/**
 * Calls Google Gemini via the official @google/genai SDK (server-side only).
 * Respects GEMINI_MODEL from env and avoids deprecated sampling parameters on Gemini 4 models.
 */
export async function callGemini(input: ProviderCallInput): Promise<ProviderCallOutput> {
  const { GEMINI_MODEL } = getEnv();
  const modelName = (input.modelOverride && input.modelOverride.trim()) || GEMINI_MODEL || 'gemini-4-hydrogen';

  const ai = new GoogleGenAI({
    apiKey: input.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const isGemini4 = modelName.startsWith('gemini-4-');

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: input.prompt,
      config: {
        ...(input.system ? { systemInstruction: input.system } : {}),
        ...(input.expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(typeof input.maxTokens === 'number' && input.maxTokens > 0
          ? { maxOutputTokens: input.maxTokens }
          : {}),
        ...(!isGemini4 && typeof input.temperature === 'number'
          ? { temperature: input.temperature }
          : {}),
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new Error('Gemini returned an empty response');
    }

    const tokens = response.usageMetadata?.totalTokenCount;
    return { text, modelName, tokens };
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
      throw new ProviderQuotaError(message, 429, false);
    }

    if (
      status === 401 ||
      status === 403 ||
      message.includes('API_KEY_INVALID') ||
      message.includes('PERMISSION_DENIED')
    ) {
      throw new ProviderQuotaError(message, status || 401, true);
    }

    throw err;
  }
}
