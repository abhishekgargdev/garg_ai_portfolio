import { ok, withAdmin } from '@/lib/api';
import { chatbotSettingsSchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await adminChatService.getSettings();
  return ok(settings);
});

export const PUT = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const body = chatbotSettingsSchema.parse(raw);
  const updated = await adminChatService.updateSettings(body, actor);
  return ok(updated);
});
