import { ok, withAdmin } from '@/lib/api';
import { adminChatConvertToQuerySchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const POST = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const raw = await req.json();
  const body = adminChatConvertToQuerySchema.parse(raw);
  const result = await adminChatService.convertToQuery(params.id, body, actor);
  return ok(result, {}, 201);
});
