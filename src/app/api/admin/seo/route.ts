import { ok, withAdmin } from '@/lib/api';
import { updateSeoConfigSchema } from '@/lib/validators/system';
import { seoService } from '@/services/seo.service';

export const GET = withAdmin(async () => {
  const overview = await seoService.getOverview();
  return ok(overview);
});

export const PUT = withAdmin(async (req, ctx) => {
  const body = updateSeoConfigSchema.parse(await req.json());
  const updated = await seoService.updateConfig(body, ctx.actor);
  return ok(updated);
});
