import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { journeyListQuerySchema } from '@/lib/validators/journey';
import { journeyService } from '@/services/journey.service';

export async function GET(req: NextRequest) {
  try {
    const rawMilestoneType = req.nextUrl.searchParams.get('milestoneType') ?? undefined;
    const parsed = journeyListQuerySchema.safeParse({
      milestoneType: rawMilestoneType || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid Journey query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { items, cached } = await journeyService.getPublicJourney(parsed.data);
    const res = ok(items, { cached, total: items.length });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/journey', method: 'GET' });
  }
}
