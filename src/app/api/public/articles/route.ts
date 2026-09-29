import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { articlesListQuerySchema } from '@/lib/validators/articles';
import { articlesService } from '@/services/articles.service';

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const parsed = articlesListQuerySchema.safeParse({
      q: params.get('q') || undefined,
      tag: params.get('tag') || undefined,
      category: params.get('category') || undefined,
      page: params.get('page') || undefined,
      limit: params.get('limit') || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid Articles query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { result, cached } = await articlesService.getPublicArticles(parsed.data);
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
    return handleApiError(err, { path: '/api/public/articles', method: 'GET' });
  }
}
