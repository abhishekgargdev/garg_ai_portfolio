import { ok, withAdmin } from '@/lib/api';
import { emailTemplateCreateSchema } from '@/lib/validators/emails';
import { emailTemplateService } from '@/services/email-template.service';

export const GET = withAdmin(async () => {
  const templates = await emailTemplateService.listTemplates();
  return ok(templates, { total: templates.length });
});

export const POST = withAdmin(async (req, { session }) => {
  const body: unknown = await req.json();
  const parsed = emailTemplateCreateSchema.parse(body);
  const created = await emailTemplateService.createTemplate(parsed, session.email);
  return ok(created, {}, 201);
});
