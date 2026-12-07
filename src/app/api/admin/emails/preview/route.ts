import { ok, withAdmin } from '@/lib/api';
import { emailTemplatePreviewSchema } from '@/lib/validators/emails';
import { emailTemplateService } from '@/services/email-template.service';

export const POST = withAdmin(async (req) => {
  const body: unknown = await req.json();
  const parsed = emailTemplatePreviewSchema.parse(body);
  const preview = emailTemplateService.previewDraft(parsed);
  return ok(preview);
});
