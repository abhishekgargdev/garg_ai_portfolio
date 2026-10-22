import { ok, withAdmin } from '@/lib/api';
import { adminChatPlaygroundSchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const POST = withAdmin(async (req) => {
  const raw = await req.json();
  const body = adminChatPlaygroundSchema.parse(raw);
  const result = await adminChatService.runPlayground(body);
  return ok(result);
});
