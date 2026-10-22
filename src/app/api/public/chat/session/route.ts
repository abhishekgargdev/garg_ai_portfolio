import { ok, withHandler } from '@/lib/api';
import {
  assertSameOriginIfPresent,
  attachChatVisitorCookie,
  extractChatVisitorMeta,
  resolveChatVisitorCookie,
} from '@/lib/chat/cookies';
import { chatSessionBodySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';

export const dynamic = 'force-dynamic';

export const POST = withHandler(async (req) => {
  assertSameOriginIfPresent(req);
  const raw = await req.json().catch(() => ({}));
  const parsed = chatSessionBodySchema.parse(raw);

  const { visitorId } = resolveChatVisitorCookie(req);
  const meta = extractChatVisitorMeta(req, visitorId);
  const session = await chatService.startOrResumeSession(parsed, meta);

  const response = ok(session, { resumed: session.resumed });
  attachChatVisitorCookie(req, response, visitorId);
  return response;
});
