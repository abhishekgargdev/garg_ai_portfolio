import { ok, withAdmin } from '@/lib/api';
import { adminChatPrivacyActionSchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const POST = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const body = adminChatPrivacyActionSchema.parse(raw);
  const result = await adminChatService.runPrivacyAction(body, actor);
  return ok(result);
});
