import { ok, withAdmin } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { mediaService } from '@/services/media.service';

export const POST = withAdmin<{ id: string }>(async (req, ctx) => {
  const formData = await req.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    throw AppError.validation('Replacement requires a file field.');
  }
  const updated = await mediaService.replaceAssetFile(ctx.params.id, file, ctx.actor);
  return ok(updated);
});
