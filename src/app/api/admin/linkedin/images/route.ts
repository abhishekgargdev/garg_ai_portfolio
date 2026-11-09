import { ok, withAdmin } from '@/lib/api';
import { imageWorklistQuerySchema } from '@/lib/validators/linkedin-images';
import { linkedinImagesService } from '@/services/linkedinImages.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const query = imageWorklistQuerySchema.parse({
    days: sp.get('days') ?? undefined,
    status: sp.get('status') ?? undefined,
  });
  const data = await linkedinImagesService.getImageWorklist(query);
  return ok(data, { count: data.items.length, days: data.days });
});
