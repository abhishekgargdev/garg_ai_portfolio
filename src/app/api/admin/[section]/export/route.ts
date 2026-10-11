import { ok, withAdmin } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export const GET = withAdmin<{ section: string }>(async (_req, { params }) => {
  const items = await sectionService.exportJson(params.section);
  return ok(items, { count: items.length, exportedAt: new Date().toISOString() });
});
