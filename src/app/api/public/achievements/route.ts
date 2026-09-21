import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { achievementQuerySchema } from '@/lib/validators/credentials';
import { credentialsService } from '@/services/credentials.service';

export async function GET(req: NextRequest) {
  try {
    const rawCategory = req.nextUrl.searchParams.get('category') ?? undefined;
    const parsed = achievementQuerySchema.safeParse({
      category: rawCategory || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid achievement query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { items, cached } = await credentialsService.getPublicAchievements(parsed.data);
    const res = ok(items, { cached, total: items.length });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/achievements', method: 'GET' });
  }
}
