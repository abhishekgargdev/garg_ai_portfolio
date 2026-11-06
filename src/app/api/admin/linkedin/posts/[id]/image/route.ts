import { ERROR_CODES } from '@/constants/errors';
import { ok, withAdmin } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { patchPostImageSchema } from '@/lib/validators/linkedin-images';
import { linkedinImagesService } from '@/services/linkedinImages.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const formData = await req.formData();
  const file = formData.get('file');
  const altText = String(formData.get('altText') ?? '');

  if (!(file instanceof File)) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Missing image file in multipart form data.', 400);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const result = await linkedinImagesService.uploadPostImage({
    postId: id,
    buffer,
    altText,
    originalName: file.name,
  });

  return ok(result);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const body = await req.json();
  const patch = patchPostImageSchema.parse(body);
  const post = await linkedinImagesService.patchPostImage(id, patch);
  return ok({ post });
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  const { id } = await params;
  const post = await linkedinImagesService.removePostImage(id);
  return ok({ post });
});
