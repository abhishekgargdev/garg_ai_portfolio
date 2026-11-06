import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';

const previewQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(30).optional().default(14),
});

export const GET = withAdmin(async (req) => {
  const { days } = previewQuerySchema.parse({
    days: req.nextUrl.searchParams.get('days') ?? undefined,
  });
  const preview = await linkedinSchedulerService.previewNextDays(days);
  return ok(preview, { count: preview.items.length, days });
});
