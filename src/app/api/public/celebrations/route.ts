import { ok, withHandler } from '@/lib/api';
import { celebrationPublicQuerySchema } from '@/lib/validators/celebrations';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const GET = withHandler(async (req) => {
  const sp = req.nextUrl.searchParams;
  const { year } = celebrationPublicQuerySchema.parse({
    year: sp.get('year') ?? undefined,
  });

  const items = await celebrationVerifyService.getPublicCelebrationsForYear(year);
  const res = ok({ items, year: year ?? new Date().getUTCFullYear() }, { count: items.length });
  res.headers.set('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  return res;
});
