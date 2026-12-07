import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '@/config/env';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_DIRECT_ATTACHMENT_BYTES,
} from '@/constants/contact';
import { ERROR_CODES } from '@/constants/errors';
import { ok, withAdmin } from '@/lib/api';
import { AppError } from '@/lib/errors';

export const POST = withAdmin(async (req) => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = getEnv();
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'Cloudinary credentials are not configured. Attach files directly (up to 5 MB) instead.',
      503,
    );
  }

  const formData = await req.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'File upload is required', 400);
  }
  if (file.size <= 0 || file.size > MAX_DIRECT_ATTACHMENT_BYTES) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'File must be between 1 B and 5 MB', 400);
  }
  if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Unsupported file type for upload', 400);
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });

  const arrayBuffer = await file.arrayBuffer();
  const base64Data = Buffer.from(arrayBuffer).toString('base64');
  const dataUri = `data:${file.type};base64,${base64Data}`;

  const requestedFolder = String(formData.get('folder') ?? formData.get('section') ?? '').trim();
  const safeSubfolder = requestedFolder
    .replace(/^portfolio\//i, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '');
  const cloudinaryFolder = safeSubfolder ? `portfolio/${safeSubfolder}` : 'portfolio/query-attachments';

  const uploaded = await cloudinary.uploader.upload(dataUri, {
    folder: cloudinaryFolder,
    resource_type: 'auto',
    use_filename: true,
    unique_filename: true,
  });

  return ok({
    url: uploaded.secure_url,
    publicId: uploaded.public_id,
    filename: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });
});
