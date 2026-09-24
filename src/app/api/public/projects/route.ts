import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { projectsListQuerySchema } from '@/lib/validators/projects';
import { projectsService } from '@/services/projects.service';

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const parsed = projectsListQuerySchema.safeParse({
      type: params.get('type') || undefined,
      tag: params.get('tag') || undefined,
      tech: params.get('tech') || undefined,
      q: params.get('q') || undefined,
      sort: params.get('sort') || undefined,
      featured: params.get('featured') || undefined,
      page: params.get('page') || undefined,
      limit: params.get('limit') || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid Projects query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { result, cached } = await projectsService.getPublicProjects(parsed.data);
    const res = ok(
      {
        items: result.items,
        facets: result.facets,
      },
      {
        cached,
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    );
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/projects', method: 'GET' });
  }
}
