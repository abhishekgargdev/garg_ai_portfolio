import { ok, withHandler } from '@/lib/api';
import { readExistingChatVisitorId } from '@/lib/chat/cookies';
import { AppError } from '@/lib/errors';
import { chatHistoryQuerySchema } from '@/lib/validators/chatbot';
import { chatService } from '@/services/chat.service';

export const dynamic = 'force-dynamic';

export const GET = withHandler(async (req) => {
  const visitorId = readExistingChatVisitorId(req);
  if (!visitorId) {
    throw AppError.unauthorized('No active chat session found.');
  }

  const conversationId = req.nextUrl.searchParams.get('conversationId') ?? '';
  const parsed = chatHistoryQuerySchema.parse({ conversationId });
  const data = await chatService.getHistory(parsed.conversationId, visitorId);

  return ok(data);
});
