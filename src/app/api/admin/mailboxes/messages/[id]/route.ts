import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

const detailQuerySchema = z.object({
  accountId: z.string().trim().min(1, 'accountId query parameter is required'),
});

export const GET = withAdmin<{ id: string }>(async (req, { params }) => {
  const { accountId } = detailQuerySchema.parse({
    accountId: req.nextUrl.searchParams.get('accountId') ?? '',
  });
  const tokenMap = extractMailboxTokenMap(req.headers);
  const detail = await mailboxService.getMessageDetail(accountId, params.id, tokenMap);
  return ok(detail);
});
