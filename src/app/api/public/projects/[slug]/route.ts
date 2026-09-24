import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { projectSlugSchema } from '@/lib/validators/projects';
import { projectsService } from '@/services/projects.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const parsedSlug = projectSlugSchema.safeParse(slug);

    if (!parsedSlug.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid project slug format.',
        400,
        parsedSlug.error.flatten(),
      );
    }

    const { payload, cached } = await projectsService.getPublicProjectBySlug(parsedSlug.data);
    const res = ok(payload, { cached });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/projects/[slug]', method: 'GET' });
  }
}
