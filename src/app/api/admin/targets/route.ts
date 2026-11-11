import { ok, withAdmin } from '@/lib/api';
import { targetCreateSchema } from '@/lib/validators/linkedin';
import { targetService } from '@/services/target.service';

export const GET = withAdmin(async () => {
  const items = await targetService.listTargets();
  return ok({ items }, { total: items.length });
});

export const POST = withAdmin(async (req, { actor }) => {
  const body = await req.json();
  const parsed = targetCreateSchema.parse(body);
  const created = await targetService.createTarget(parsed, actor);
  return ok(created, {}, 201);
});
