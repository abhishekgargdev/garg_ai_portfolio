import { ok, withAdmin } from '@/lib/api';
import { mediaUpdateSchema } from '@/lib/validators/system';
import { mediaService } from '@/services/media.service';

export const PATCH = withAdmin<{ id: string }>(async (req, ctx) => {
  const body = mediaUpdateSchema.parse(await req.json());
  const updated = await mediaService.updateAsset(ctx.params.id, body, ctx.actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, ctx) => {
  const result = await mediaService.deleteAssetSafe(ctx.params.id, ctx.actor);
  return ok(result);
});
