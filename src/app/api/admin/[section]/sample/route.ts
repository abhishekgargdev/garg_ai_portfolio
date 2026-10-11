import { ok, withAdmin } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export const GET = withAdmin<{ section: string }>(async (_req, { params }) => {
  const sample = sectionService.getSampleJson(params.section);
  return ok(sample, { section: params.section });
});
