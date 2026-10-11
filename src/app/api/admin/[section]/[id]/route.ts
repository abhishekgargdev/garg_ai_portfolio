import { ok, withAdmin } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export const GET = withAdmin<{ section: string; id: string }>(async (_req, { params }) => {
  const item = await sectionService.getById(params.section, params.id);
  return ok(item);
});

export const PUT = withAdmin<{ section: string; id: string }>(
  async (req, { params, session }) => {
    const body = (await req.json()) as Record<string, unknown>;
    const updated = await sectionService.update(params.section, params.id, body, session.email);
    return ok(updated);
  },
);

export const DELETE = withAdmin<{ section: string; id: string }>(
  async (_req, { params, session }) => {
    await sectionService.delete(params.section, params.id, session.email);
    return ok({ deleted: true, id: params.id });
  },
);
