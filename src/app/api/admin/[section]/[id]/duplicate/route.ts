import { ok, withAdmin } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export const POST = withAdmin<{ section: string; id: string }>(
  async (_req, { params, session }) => {
    const duplicated = await sectionService.duplicate(params.section, params.id, session.email);
    return ok(duplicated, null, 201);
  },
);
