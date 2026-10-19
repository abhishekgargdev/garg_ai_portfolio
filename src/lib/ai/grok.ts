import { getEnv } from '@/config/env';
import { AI_REQUEST_TIMEOUT_MS } from '@/constants/ai';
import {
  ProviderQuotaError,
  type ProviderCallInput,
  type ProviderCallOutput,
} from '@/lib/ai/types';

interface OpenAiChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { total_tokens?: number };
  error?: { message?: string };
}

/**
 * Calls Grok (xAI) via its configurable OpenAI-compatible chat completions endpoint.
 */
export async function callGrok(input: ProviderCallInput): Promise<ProviderCallOutput> {
  const { GROK_MODEL, GROK_BASE_URL } = getEnv();
  const modelName = (input.modelOverride && input.modelOverride.trim()) || GROK_MODEL;
  const endpoint = `${GROK_BASE_URL.replace(/\/+$/, '')}/chat/completions`;

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (input.system) {
    messages.push({ role: 'system', content: input.system });
  }
  messages.push({ role: 'user', content: input.prompt });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages,
        temperature: input.temperature ?? 0.3,
        ...(typeof input.maxTokens === 'number' && input.maxTokens > 0
          ? { max_tokens: input.maxTokens }
          : {}),
        ...(input.expectJson ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;

    if (response.status === 429) {
      throw new ProviderQuotaError(data.error?.message ?? 'Grok rate limit exceeded', 429, false);
    }
    if (response.status === 401 || response.status === 403) {
      throw new ProviderQuotaError(data.error?.message ?? 'Grok API key rejected', response.status, true);
    }
    if (!response.ok) {
      throw new Error(data.error?.message ?? `Grok API error (${response.status})`);
    }

    const text = (data.choices?.[0]?.message?.content ?? '').trim();
    if (!text) {
      throw new Error('Grok returned an empty response');
    }

    return {
      text,
      modelName,
      tokens: data.usage?.total_tokens,
    };
  } finally {
    clearTimeout(timer);
  }
}
