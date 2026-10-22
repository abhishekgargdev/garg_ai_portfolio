import { ok, withAdmin } from '@/lib/api';
import { adminChatInsightsQuerySchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (req) => {
  const rawDays = req.nextUrl.searchParams.get('days');
  const parsed = adminChatInsightsQuerySchema.parse(rawDays ? { days: rawDays } : {});
  const insights = await adminChatService.getInsights(parsed.days);
  return ok(insights);
});
