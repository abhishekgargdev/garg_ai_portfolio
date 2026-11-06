import { ok, withAdmin } from '@/lib/api';
import { generateImagePromptsRequestSchema } from '@/lib/validators/linkedin-images';
import { linkedinImagesService } from '@/services/linkedinImages.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const raw = await req.json().catch(() => ({}));
  const parsed = generateImagePromptsRequestSchema.parse(raw);
  const result = await linkedinImagesService.generateImagePrompts(id, parsed);
  return ok(result);
});
