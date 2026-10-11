import { ok, withAdmin } from '@/lib/api';
import { publishActionSchema } from '@/lib/validators/common';
import { sectionService } from '@/services/section.service';

export const POST = withAdmin<{ section: string; id: string }>(
  async (req, { params, session }) => {
    const raw = await req.json();
    const parsed = publishActionSchema.parse(raw);
    const updated = await sectionService.publishAction(
      params.section,
      params.id,
      parsed,
      session.email,
    );
    return ok(updated);
  },
);
