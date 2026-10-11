import type { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { sectionService } from '@/services/section.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ section: string }> },
) {
  try {
    const { section } = await context.params;
    const { items, cached } = await sectionService.listPublicCached(section);
    return ok(items, { cached, count: items.length });
  } catch (err) {
    return handleApiError(err, { route: 'public/[section]' });
  }
}
