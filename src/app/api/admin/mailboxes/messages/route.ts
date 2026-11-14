import { ok, withAdmin } from '@/lib/api';
import { mailboxMessagesQuerySchema } from '@/lib/validators/mailboxes';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = mailboxMessagesQuerySchema.parse({
    accountIds: sp.get('accountIds') ?? undefined,
    q: sp.get('q') ?? undefined,
    unreadOnly: sp.get('unreadOnly') ?? undefined,
    hasAttachment: sp.get('hasAttachment') ?? undefined,
    category: sp.get('category') ?? undefined,
    olderThanDays: sp.get('olderThanDays') ?? undefined,
    sender: sp.get('sender') ?? undefined,
    pageTokens: sp.get('pageTokens') ?? undefined,
    limit: sp.get('limit') ?? undefined,
  });

  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.listUnifiedMessages(parsed, tokenMap);
  return ok(result, {
    total: result.messages.length,
    hasMore: result.hasMore,
  });
});
