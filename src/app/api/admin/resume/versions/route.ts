import { ERROR_CODES } from '@/constants/errors';
import { ok, withAdmin } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { duplicateResumeVersionSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const GET = withAdmin(async (req) => {
  const q = req.nextUrl.searchParams.get('q') ?? undefined;
  const items = await resumeService.listVersions(q);
  return ok({ items }, { total: items.length });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = duplicateResumeVersionSchema.parse(body);
  const duplicated = await resumeService.duplicateVersion(parsed.versionId, parsed.title);
  return ok(duplicated, {}, 201);
});

export const DELETE = withAdmin(async (req) => {
  const id = req.nextUrl.searchParams.get('id')?.trim() ?? '';
  if (!id) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Query parameter "id" is required.', 400);
  }
  await resumeService.deleteVersion(id);
  return ok({ deleted: true, id });
});
