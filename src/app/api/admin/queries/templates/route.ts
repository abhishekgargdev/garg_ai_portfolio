import { ok, withAdmin } from '@/lib/api';
import { replyTemplateInputSchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const GET = withAdmin(async () => {
  const templates = await queryService.listTemplates();
  return ok(templates);
});

export const POST = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const parsed = replyTemplateInputSchema.parse(raw);
  const created = await queryService.createTemplate(parsed, actor);
  return ok(created, {}, 201);
});
