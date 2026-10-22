import { ok, withHandler } from '@/lib/api';
import { assertSameOriginIfPresent, readExistingChatVisitorId } from '@/lib/chat/cookies';
import { AppError } from '@/lib/errors';
import { chatRateBodySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';

export const dynamic = 'force-dynamic';

export const POST = withHandler(async (req) => {
  assertSameOriginIfPresent(req);
  const visitorId = readExistingChatVisitorId(req);
  if (!visitorId) {
    throw AppError.unauthorized('No active chat session found.');
  }

  const raw = await req.json();
  const parsed = chatRateBodySchema.parse(raw);
  const updated = await chatService.rateConversation(
    parsed.conversationId,
    parsed.rating,
    visitorId,
  );

  return ok(updated);
});
