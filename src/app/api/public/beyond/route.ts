import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { beyondListQuerySchema } from '@/lib/validators/beyond';
import { beyondService } from '@/services/beyond.service';

export async function GET(req: NextRequest) {
  try {
    const rawCategory = req.nextUrl.searchParams.get('category') ?? undefined;
    const rawFeatured = req.nextUrl.searchParams.get('featured') ?? undefined;

    const parsed = beyondListQuerySchema.safeParse({
      category: rawCategory || undefined,
      featured: rawFeatured || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid Beyond the Code query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { items, cached } = await beyondService.getPublicBeyond(parsed.data);
    const res = ok(items, { cached, total: items.length });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/beyond', method: 'GET' });
  }
}
