import { ok, withAdmin } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { mediaService } from '@/services/media.service';

export const GET = withAdmin(async (req) => {
  const folder = req.nextUrl.searchParams.get('folder') ?? undefined;
  const tag = req.nextUrl.searchParams.get('tag') ?? undefined;
  const resourceType = req.nextUrl.searchParams.get('resourceType') ?? undefined;
  const q = req.nextUrl.searchParams.get('q') ?? undefined;

  const data = await mediaService.listAssets({ folder, tag, resourceType, q });
  return ok(data);
});

export const POST = withAdmin(async (req, ctx) => {
  const formData = await req.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    throw AppError.validation('Upload requires a file field in multipart form data.');
  }

  const folder = String(formData.get('folder') ?? 'general');
  const rawTags = String(formData.get('tags') ?? '');
  const alt = String(formData.get('alt') ?? '');
  const tags = rawTags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const asset = await mediaService.uploadFile(file, { folder, tags, alt }, ctx.actor);
  return ok(asset, null, 201);
});
