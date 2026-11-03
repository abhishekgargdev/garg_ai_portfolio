import { ok, withAdmin } from '@/lib/api';
import { tokenService } from '@/services/token.service';

export const POST = withAdmin<{ id: string }>(async (_req, ctx) => {
  const { id } = await ctx.params;
  const result = await tokenService.testConnection(id);
  const res = ok(result);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
