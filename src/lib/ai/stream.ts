import { GoogleGenAI, type FunctionDeclaration } from '@google/genai';
import { getEnv } from '@/config/env';
import {
  AI_COOLDOWN_MINUTES,
  DEFAULT_AI_ROUTING,
  type AiProviderName,
  type AiTaskType,
} from '@/constants/ai';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import {
  acquireKey,
  getProviderKeys,
  markKeyCooldown,
  markKeyDead,
} from '@/lib/ai/keyPool';
import { ProviderQuotaError } from '@/lib/ai/types';
import { AiUsageModel } from '@/models/ai-usage.model';

export interface StreamConversationTurn {
  role: 'user' | 'model';
  text: string;
}

export interface StreamToolExecutorResult {
  toolCallId: string;
  name: string;
  response: Record<string, unknown>;
}

export interface StreamChatOptions {
  task: AiTaskType;
  system: string;
  history: StreamConversationTurn[];
  userMessage: string;
  providers?: AiProviderName[];
  modelOverride?: string;
  maxTokens?: number;
  tools?: FunctionDeclaration[];
  signal?: AbortSignal;
  onToken: (token: string) => void;
  onToolCall?: (call: {
    id: string;
    name: string;
    args: Record<string, unknown>;
  }) => Promise<Record<string, unknown>>;
}

export interface StreamChatResult {
  text: string;
  provider: AiProviderName;
  modelName: string;
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number;
}

async function logStreamUsage(entry: {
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
    logger.warn('Failed to persist streaming AiUsage telemetry', { error: err });
  }
}

function classifyGeminiError(err: unknown): never {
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

async function streamViaGemini(
  apiKey: string,
  options: StreamChatOptions,
): Promise<{
  text: string;
  modelName: string;
  tokensIn: number | null;
  tokensOut: number | null;
}> {
  const { GEMINI_MODEL } = getEnv();
  const modelName =
    (options.modelOverride && options.modelOverride.trim()) ||
    GEMINI_MODEL ||
    'gemini-4-hydrogen';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const baseContents: Array<Record<string, unknown>> = [
    ...options.history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: options.userMessage }],
    },
  ];

  const isGemini4 = modelName.startsWith('gemini-4-');
  const buildConfig = () => ({
    systemInstruction: options.system,
    ...(typeof options.maxTokens === 'number' && options.maxTokens > 0
      ? { maxOutputTokens: options.maxTokens }
      : {}),
    ...(!isGemini4 ? { temperature: 0.25 } : {}),
    ...(options.tools && options.tools.length > 0
      ? { tools: [{ functionDeclarations: options.tools }] }
      : {}),
  });

  try {
    let fullText = '';
    let tokensIn: number | null = null;
    let tokensOut: number | null = null;
    const pendingCalls: Array<{ id: string; name: string; args: Record<string, unknown> }> = [];
    let modelContentForFollowup: Record<string, unknown> | undefined;

    const firstStream = await ai.models.generateContentStream({
      model: modelName,
      contents: baseContents as never,
      config: buildConfig(),
    });

    for await (const chunk of firstStream) {
      if (options.signal?.aborted) break;

      if (chunk.usageMetadata) {
        tokensIn = chunk.usageMetadata.promptTokenCount ?? tokensIn;
        tokensOut = chunk.usageMetadata.candidatesTokenCount ?? tokensOut;
      }

      if (chunk.functionCalls && chunk.functionCalls.length > 0) {
        for (const fc of chunk.functionCalls) {
          if (fc.name) {
            pendingCalls.push({
              id: fc.id || `fc_${pendingCalls.length + 1}`,
              name: fc.name,
              args: (fc.args as Record<string, unknown>) ?? {},
            });
          }
        }
        if (chunk.candidates?.[0]?.content) {
          modelContentForFollowup = chunk.candidates[0].content as unknown as Record<string, unknown>;
        }
      }

      const chunkText = chunk.text;
      if (chunkText) {
        fullText += chunkText;
        options.onToken(chunkText);
      }
    }

    // Execute requested function calls server-side and stream final grounded response
    if (pendingCalls.length > 0 && options.onToolCall && !options.signal?.aborted) {
      const responseParts: Array<Record<string, unknown>> = [];
      for (const call of pendingCalls.slice(0, 4)) {
        const result = await options.onToolCall(call);
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: call.name,
            response: result,
          },
        });
      }

      const followUpContents = [
        ...baseContents,
        modelContentForFollowup ?? {
          role: 'model',
          parts: pendingCalls.map((c) => ({
            functionCall: { id: c.id, name: c.name, args: c.args },
          })),
        },
        {
          role: 'user',
          parts: responseParts,
        },
      ];

      const secondStream = await ai.models.generateContentStream({
        model: modelName,
        contents: followUpContents as never,
        config: {
          systemInstruction: options.system,
          ...(typeof options.maxTokens === 'number' && options.maxTokens > 0
            ? { maxOutputTokens: options.maxTokens }
            : {}),
          ...(!isGemini4 ? { temperature: 0.25 } : {}),
        },
      });

      for await (const chunk of secondStream) {
        if (options.signal?.aborted) break;
        if (chunk.usageMetadata) {
          tokensIn = (tokensIn ?? 0) + (chunk.usageMetadata.promptTokenCount ?? 0);
          tokensOut = (tokensOut ?? 0) + (chunk.usageMetadata.candidatesTokenCount ?? 0);
        }
        const chunkText = chunk.text;
        if (chunkText) {
          fullText += chunkText;
          options.onToken(chunkText);
        }
      }
    }

    if (!fullText.trim() && !options.signal?.aborted) {
      throw new Error('Gemini stream returned empty output');
    }

    return { text: fullText, modelName, tokensIn, tokensOut };
  } catch (err) {
    classifyGeminiError(err);
  }
}

async function streamViaOpenAiCompatible(
  provider: 'grok' | 'nvidia',
  apiKey: string,
  options: StreamChatOptions,
): Promise<{
  text: string;
  modelName: string;
  tokensIn: number | null;
  tokensOut: number | null;
}> {
  const env = getEnv();
  const baseUrl = provider === 'grok' ? env.GROK_BASE_URL : env.NVIDIA_BASE_URL;
  const modelName = provider === 'grok' ? env.GROK_MODEL : env.NVIDIA_MODEL;
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: options.system },
    ...options.history.map((turn) => ({
      role: (turn.role === 'model' ? 'assistant' : 'user') as 'assistant' | 'user',
      content: turn.text,
    })),
    { role: 'user', content: options.userMessage },
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      messages,
      temperature: 0.25,
      stream: true,
      ...(typeof options.maxTokens === 'number' && options.maxTokens > 0
        ? { max_tokens: options.maxTokens }
        : {}),
    }),
    signal: options.signal,
  });

  if (response.status === 429) {
    throw new ProviderQuotaError(`${provider} rate limit exceeded`, 429, false);
  }
  if (response.status === 401 || response.status === 403) {
    throw new ProviderQuotaError(`${provider} API key rejected`, response.status, true);
  }
  if (!response.ok || !response.body) {
    throw new Error(`${provider} streaming API error (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    if (options.signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      break;
    }
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) {
          fullText += delta;
          options.onToken(delta);
        }
      } catch {
        // Ignore partial non-JSON lines
      }
    }
  }

  if (!fullText.trim() && !options.signal?.aborted) {
    throw new Error(`${provider} stream returned empty output`);
  }

  return { text: fullText, modelName, tokensIn: null, tokensOut: null };
}

/**
 * Streams a chatbot turn across the configured provider fallback chain with Redis key rotation,
 * cooldown handling, server-side tool execution, and AiUsage logging.
 */
export async function streamAiChat(options: StreamChatOptions): Promise<StreamChatResult> {
  const chain =
    options.providers && options.providers.length > 0
      ? options.providers
      : DEFAULT_AI_ROUTING[options.task];
  const errors: string[] = [];

  for (const provider of chain) {
    if (options.signal?.aborted) {
      throw new Error('Aborted');
    }

    const totalKeys = getProviderKeys(provider).length;
    if (totalKeys === 0) {
      errors.push(`${provider}: no keys configured`);
      continue;
    }

    for (let attempt = 0; attempt < totalKeys; attempt += 1) {
      const selected = await acquireKey(provider);
      if (!selected) {
        errors.push(`${provider}: all keys cooling down`);
        break;
      }

      const startedAt = Date.now();
      let emittedAnyToken = false;

      try {
        const wrappedOptions: StreamChatOptions = {
          ...options,
          onToken: (tok) => {
            emittedAnyToken = true;
            options.onToken(tok);
          },
        };

        const out =
          provider === 'gemini'
            ? await streamViaGemini(selected.key, wrappedOptions)
            : await streamViaOpenAiCompatible(provider, selected.key, wrappedOptions);

        const latencyMs = Date.now() - startedAt;
        const totalTokens =
          typeof out.tokensIn === 'number' || typeof out.tokensOut === 'number'
            ? (out.tokensIn ?? 0) + (out.tokensOut ?? 0)
            : undefined;

        await logStreamUsage({
          task: options.task,
          provider,
          maskedKeyId: selected.maskedId,
          modelName: out.modelName,
          success: true,
          latencyMs,
          tokens: totalTokens,
        });

        return {
          text: out.text,
          provider,
          modelName: out.modelName,
          tokensIn: out.tokensIn,
          tokensOut: out.tokensOut,
          latencyMs,
        };
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${provider}(${selected.maskedId}): ${msg}`);

        await logStreamUsage({
          task: options.task,
          provider,
          maskedKeyId: selected.maskedId,
          modelName: provider,
          success: false,
          latencyMs,
          error: msg.slice(0, 400),
        });

        if (err instanceof ProviderQuotaError) {
          if (err.isDeadKey) {
            await markKeyDead(provider, selected.index);
          } else {
            await markKeyCooldown(provider, selected.index, AI_COOLDOWN_MINUTES);
          }
          if (!emittedAnyToken) continue;
        }

        if (emittedAnyToken) {
          throw err;
        }
        break;
      }
    }
  }

  throw new Error(`All configured AI providers failed: ${errors.join(' | ')}`);
}
