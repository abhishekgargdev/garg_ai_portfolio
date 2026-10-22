import { ok, withAdmin } from '@/lib/api';
import { adminChatUpdateSchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const detail = await adminChatService.getConversationDetail(params.id, actor);
  return ok(detail);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const raw = await req.json();
  const body = adminChatUpdateSchema.parse(raw);
  const updated = await adminChatService.updateConversation(params.id, body, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const result = await adminChatService.deleteConversation(params.id, actor);
  return ok(result);
});
