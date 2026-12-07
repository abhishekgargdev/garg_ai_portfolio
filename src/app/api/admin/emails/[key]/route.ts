import type { NextRequest } from 'next/server';
import { ok, withAdmin, type AdminRouteContext } from '@/lib/api';
import { emailTemplateUpdateSchema } from '@/lib/validators/emails';
import { emailTemplateService } from '@/services/email-template.service';

async function handleUpdate(req: NextRequest, ctx: AdminRouteContext<{ key: string }>) {
  const body: unknown = await req.json();
  const parsed = emailTemplateUpdateSchema.parse(body);
  const updated = await emailTemplateService.updateTemplate(
    ctx.params.key,
    parsed,
    ctx.session.email,
  );
  return ok(updated);
}

export const PUT = withAdmin<{ key: string }>(handleUpdate);

export const PATCH = withAdmin<{ key: string }>(handleUpdate);

export const DELETE = withAdmin<{ key: string }>(async (_req, { params, session }) => {
  const result = await emailTemplateService.deleteOrResetTemplate(params.key, session.email);
  return ok(result);
});
