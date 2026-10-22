import { ok, withAdmin } from '@/lib/api';
import { adminChatListQuerySchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (req) => {
  const rawQuery: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    if (value !== '') rawQuery[key] = value;
  });

  const parsed = adminChatListQuerySchema.parse(rawQuery);
  const data = await adminChatService.listConversations(parsed);
  return ok(data, { pagination: data.pagination });
});
