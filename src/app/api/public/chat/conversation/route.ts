import { ok, withHandler } from '@/lib/api';
import { assertSameOriginIfPresent, readExistingChatVisitorId } from '@/lib/chat/cookies';
import { AppError } from '@/lib/errors';
import { chatDeleteConversationBodySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';

export const dynamic = 'force-dynamic';

export const DELETE = withHandler(async (req) => {
  assertSameOriginIfPresent(req);
  const visitorId = readExistingChatVisitorId(req);
  if (!visitorId) {
    throw AppError.unauthorized('No active chat session found.');
  }

  const raw = await req.json().catch(() => ({}));
  const parsed = chatDeleteConversationBodySchema.parse(raw);
  const result = await chatService.clearVisitorConversation(visitorId, parsed.conversationId);

  return ok(result);
});
