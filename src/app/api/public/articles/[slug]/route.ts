import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { articleSlugSchema } from '@/lib/validators/articles';
import { articlesService } from '@/services/articles.service';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const parsed = articleSlugSchema.safeParse(slug);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid article slug format.',
        400,
        parsed.error.flatten(),
      );
    }

    const { payload, cached } = await articlesService.getPublicArticleBySlug(parsed.data);
    const res = ok(payload, { cached });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/articles/[slug]', method: 'GET' });
  }
}
