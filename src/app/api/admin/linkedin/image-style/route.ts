import { ok, withAdmin } from '@/lib/api';
import { imageStyleProfileUpdateSchema } from '@/lib/validators/linkedin-images';
import { linkedinImagesService } from '@/services/linkedinImages.service';

export const GET = withAdmin(async () => {
  const profile = await linkedinImagesService.getStyleProfile();
  return ok(profile);
});

export const PUT = withAdmin(async (req) => {
  const body = await req.json();
  const patch = imageStyleProfileUpdateSchema.parse(body);
  const updated = await linkedinImagesService.updateStyleProfile(patch);
  return ok(updated);
});
