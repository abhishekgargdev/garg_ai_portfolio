import { ok, withAdmin } from '@/lib/api';
import { importPayloadSchema } from '@/lib/validators/common';
import { sectionService } from '@/services/section.service';

export const POST = withAdmin<{ section: string }>(async (req, { params, session }) => {
  const raw = await req.json();
  const parsed = importPayloadSchema.parse(raw);
  const result = await sectionService.importJson(
    params.section,
    parsed.items,
    parsed.commit,
    parsed.mode,
    session.email,
  );
  return ok(result);
});
