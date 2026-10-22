import { API_ROUTES } from '@/constants/routes';
import type {
  ChatMessageBody,
  ChatRichBlock,
  ChatSseDonePayload,
  ChatSseErrorPayload,
  ChatSseEvent,
  ChatSseToolEndPayload,
  ChatSseToolStartPayload,
  ChatTransport,
} from '@/types/chatbot';

export interface ParsedSseResult {
  events: ChatSseEvent[];
  remainder: string;
}

/**
 * Pure incremental SSE frame parser handling partial chunks, multi-line data frames,
 * and heartbeat comment lines (`: heartbeat ...`).
 */
export function parseSseFrames(buffer: string): ParsedSseResult {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const segments = normalized.split('\n\n');
  const remainder = segments.pop() ?? '';
  const events: ChatSseEvent[] = [];

  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;

    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of trimmed.split('\n')) {
      if (line.startsWith(':')) {
        // SSE comment / heartbeat
        continue;
      }
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) continue;
    const rawData = dataLines.join('\n');

    try {
      const parsed = JSON.parse(rawData) as unknown;
      switch (eventName) {
        case 'token':
          events.push({ event: 'token', data: parsed as { text: string } });
          break;
        case 'block':
          events.push({ event: 'block', data: parsed as ChatRichBlock });
          break;
        case 'tool_start':
          events.push({ event: 'tool_start', data: parsed as ChatSseToolStartPayload });
          break;
        case 'tool_end':
          events.push({ event: 'tool_end', data: parsed as ChatSseToolEndPayload });
          break;
        case 'done':
          events.push({ event: 'done', data: parsed as ChatSseDonePayload });
          break;
        case 'error':
          events.push({ event: 'error', data: parsed as ChatSseErrorPayload });
          break;
        default:
          break;
      }
    } catch {
      // Ignore malformed JSON frames safely
    }
  }

  return { events, remainder };
}

export interface SseChatTransportOptions {
  endpoint?: string;
  fetchImpl?: typeof fetch;
}

/**
 * SSE implementation of ChatTransport. Supports streaming token/block/tool/done/error events,
 * clean client-side AbortController cancellation, and reconnect by replaying the last payload.
 */
export class SseChatTransport implements ChatTransport {
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;
  private controller: AbortController | null = null;
  private lastPayload: ChatMessageBody | null = null;

  private readonly tokenListeners = new Set<(token: string) => void>();
  private readonly blockListeners = new Set<(block: ChatRichBlock) => void>();
  private readonly toolStartListeners = new Set<(payload: ChatSseToolStartPayload) => void>();
  private readonly toolEndListeners = new Set<(payload: ChatSseToolEndPayload) => void>();
  private readonly doneListeners = new Set<(payload: ChatSseDonePayload) => void>();
  private readonly errorListeners = new Set<(payload: ChatSseErrorPayload) => void>();

  constructor(options?: SseChatTransportOptions) {
    this.endpoint = options?.endpoint ?? API_ROUTES.PUBLIC_CHAT_MESSAGE;
    this.fetchImpl = options?.fetchImpl ?? ((...args) => fetch(...args));
  }

  onToken(handler: (token: string) => void): () => void {
    this.tokenListeners.add(handler);
    return () => this.tokenListeners.delete(handler);
  }

  onBlock(handler: (block: ChatRichBlock) => void): () => void {
    this.blockListeners.add(handler);
    return () => this.blockListeners.delete(handler);
  }

  onToolStart(handler: (payload: ChatSseToolStartPayload) => void): () => void {
    this.toolStartListeners.add(handler);
    return () => this.toolStartListeners.delete(handler);
  }

  onToolEnd(handler: (payload: ChatSseToolEndPayload) => void): () => void {
    this.toolEndListeners.add(handler);
    return () => this.toolEndListeners.delete(handler);
  }

  onDone(handler: (payload: ChatSseDonePayload) => void): () => void {
    this.doneListeners.add(handler);
    return () => this.doneListeners.delete(handler);
  }

  onError(handler: (payload: ChatSseErrorPayload) => void): () => void {
    this.errorListeners.add(handler);
    return () => this.errorListeners.delete(handler);
  }

  abort(): void {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
  }

  async reconnect(): Promise<void> {
    if (!this.lastPayload) return;
    await this.send(this.lastPayload);
  }

  private dispatch(ev: ChatSseEvent): void {
    switch (ev.event) {
      case 'token':
        this.tokenListeners.forEach((fn) => fn(ev.data.text));
        break;
      case 'block':
        this.blockListeners.forEach((fn) => fn(ev.data));
        break;
      case 'tool_start':
        this.toolStartListeners.forEach((fn) => fn(ev.data));
        break;
      case 'tool_end':
        this.toolEndListeners.forEach((fn) => fn(ev.data));
        break;
      case 'done':
        this.doneListeners.forEach((fn) => fn(ev.data));
        break;
      case 'error':
        this.errorListeners.forEach((fn) => fn(ev.data));
        break;
    }
  }

  async send(payload: ChatMessageBody): Promise<void> {
    this.abort();
    this.lastPayload = payload;
    const controller = new AbortController();
    this.controller = controller;

    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        const errJson = (await response.json().catch(() => null)) as {
          error?: { code?: string; message?: string; details?: { retryAfterSeconds?: number } };
        } | null;
        this.dispatch({
          event: 'error',
          data: {
            code: errJson?.error?.code ?? 'REQUEST_FAILED',
            message:
              errJson?.error?.message ??
              `Unable to reach the assistant (${response.status}). Please try again.`,
            retryAfterSeconds: errJson?.error?.details?.retryAfterSeconds,
          },
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        if (controller.signal.aborted) {
          await reader.cancel().catch(() => undefined);
          break;
        }
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const { events, remainder } = parseSseFrames(buffer);
        buffer = remainder;
        for (const ev of events) {
          this.dispatch(ev);
        }
      }

      if (buffer.trim()) {
        const { events } = parseSseFrames(`${buffer}\n\n`);
        for (const ev of events) {
          this.dispatch(ev);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      this.dispatch({
        event: 'error',
        data: {
          code: 'NETWORK_ERROR',
          message: 'Connection interrupted. Check your network and try again.',
        },
      });
    } finally {
      if (this.controller === controller) {
        this.controller = null;
      }
    }
  }
}
