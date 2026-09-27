import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { getTotalSkillCount } from '@/lib/skills';
import { skillsListQuerySchema } from '@/lib/validators/skills';
import { skillsService } from '@/services/skills.service';

export async function GET(req: NextRequest) {
  try {
    const rawQ = req.nextUrl.searchParams.get('q') ?? undefined;
    const rawCategory = req.nextUrl.searchParams.get('category') ?? undefined;
    const rawFeatured = req.nextUrl.searchParams.get('featured') ?? undefined;

    const parsed = skillsListQuerySchema.safeParse({
      q: rawQ || undefined,
      category: rawCategory || undefined,
      featured: rawFeatured || undefined,
    });

    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid Skills query parameters.',
        400,
        parsed.error.flatten(),
      );
    }

    const { categories, cached } = await skillsService.getPublicSkills(parsed.data);
    const res = ok(categories, {
      cached,
      total: categories.length,
      totalSkills: getTotalSkillCount(categories),
    });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/skills', method: 'GET' });
  }
}
