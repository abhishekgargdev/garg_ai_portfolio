import { ok, withHandler } from '@/lib/api';
import { assertSameOriginIfPresent, readExistingChatVisitorId } from '@/lib/chat/cookies';
import { AppError } from '@/lib/errors';
import { chatFeedbackBodySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';

export const dynamic = 'force-dynamic';

export const POST = withHandler(async (req) => {
  assertSameOriginIfPresent(req);
  const visitorId = readExistingChatVisitorId(req);
  if (!visitorId) {
    throw AppError.unauthorized('No active chat session found.');
  }

  const raw = await req.json();
  const parsed = chatFeedbackBodySchema.parse(raw);
  const updated = await chatService.submitFeedback(parsed.messageId, parsed.feedback, visitorId);

  return ok(updated);
});
