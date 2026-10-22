import type { NextRequest } from 'next/server';
import { CHAT_SSE_HEARTBEAT_MS } from '@/constants/chatbot';
import { ERROR_CODES } from '@/constants/errors';
import { fail, handleApiError } from '@/lib/api';
import {
  assertSameOriginIfPresent,
  extractChatVisitorMeta,
  readExistingChatVisitorId,
} from '@/lib/chat/cookies';
import { AppError } from '@/lib/errors';
import { chatMessageBodySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';
import type { ChatSseEvent } from '@/types/chatbot';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function formatSseFrame(ev: ChatSseEvent): string {
  return `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
}

export async function POST(req: NextRequest) {
  try {
    assertSameOriginIfPresent(req);
  } catch (err) {
    return handleApiError(err, { path: req.nextUrl.pathname, method: req.method });
  }

  const visitorId = readExistingChatVisitorId(req);
  if (!visitorId) {
    return fail(
      new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Chat session cookie missing. Please refresh to start a chat.',
        401,
      ),
    );
  }

  let parsedBody;
  try {
    const raw = await req.json();
    parsedBody = chatMessageBodySchema.parse(raw);
  } catch (err) {
    return handleApiError(err, { path: req.nextUrl.pathname, method: req.method });
  }

  const meta = extractChatVisitorMeta(req, visitorId);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed by client abort
        }
      };

      const heartbeat = setInterval(() => {
        safeEnqueue(`: heartbeat ${Date.now()}\n\n`);
      }, CHAT_SSE_HEARTBEAT_MS);

      const onAbort = () => {
        clearInterval(heartbeat);
        safeClose();
      };

      req.signal.addEventListener('abort', onAbort, { once: true });

      try {
        await chatService.processMessageStream(
          parsedBody,
          meta,
          (ev) => {
            safeEnqueue(formatSseFrame(ev));
          },
          req.signal,
        );
      } catch (err) {
        if (!req.signal.aborted) {
          const message =
            err instanceof Error
              ? err.message
              : 'Something went wrong while generating a reply. Please try again.';
          safeEnqueue(
            formatSseFrame({
              event: 'error',
              data: {
                code: ERROR_CODES.INTERNAL_ERROR,
                message,
              },
            }),
          );
        }
      } finally {
        clearInterval(heartbeat);
        req.signal.removeEventListener('abort', onAbort);
        safeClose();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
