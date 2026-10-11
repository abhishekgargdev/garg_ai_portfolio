import { ok, withAdmin } from '@/lib/api';
import { reorderSchema } from '@/lib/validators/common';
import { sectionService } from '@/services/section.service';

export const POST = withAdmin<{ section: string }>(async (req, { params, session }) => {
  const raw = await req.json();
  const parsed = reorderSchema.parse(raw);
  await sectionService.reorder(params.section, parsed.orderedIds, session.email);
  return ok({ reordered: true, count: parsed.orderedIds.length });
});
