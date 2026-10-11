import { ok, withAdmin } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export const GET = withAdmin<{ section: string }>(async (req, { params }) => {
  const slug = req.nextUrl.searchParams.get('slug') ?? '';
  const excludeId = req.nextUrl.searchParams.get('excludeId') ?? undefined;
  const result = await sectionService.checkSlug(params.section, slug, excludeId);
  return ok(result);
});
