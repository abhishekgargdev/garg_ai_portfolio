import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm']);
const ALLOWED_DOC_MIME = new Set(['application/pdf']);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  format: string;
  bytes: number;
  resourceType: 'image' | 'video' | 'raw';
}

function configureCloudinary(): string {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_BASE_FOLDER } =
    getEnv();

  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'Cloudinary credentials are not configured in environment secrets.',
      503,
    );
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });

  return CLOUDINARY_BASE_FOLDER;
}

/**
 * Sanitizes section folder names to lowercase alphanumeric slugs to prevent path traversal.
 */
function sanitizeFolder(section?: string): string {
  const cleaned = (section ?? 'general').toLowerCase().replace(/[^a-z0-9-_]/g, '');
  return cleaned || 'general';
}

/**
 * Validates MIME type and size, then uploads a Buffer to Cloudinary under the section folder.
 */
export async function uploadAsset(
  buffer: Buffer,
  mimeType: string,
  section?: string,
): Promise<CloudinaryUploadResult> {
  const baseFolder = configureCloudinary();

  let resourceType: 'image' | 'video' | 'raw';
  let maxSize: number;

  if (ALLOWED_IMAGE_MIME.has(mimeType)) {
    resourceType = 'image';
    maxSize = MAX_IMAGE_BYTES;
  } else if (ALLOWED_VIDEO_MIME.has(mimeType)) {
    resourceType = 'video';
    maxSize = MAX_VIDEO_BYTES;
  } else if (ALLOWED_DOC_MIME.has(mimeType)) {
    resourceType = 'raw';
    maxSize = MAX_PDF_BYTES;
  } else {
    throw new AppError(
      ERROR_CODES.UPLOAD_ERROR,
      `Unsupported file type: ${mimeType}. Allowed: JPEG, PNG, WebP, AVIF, GIF, MP4, WebM, PDF.`,
      400,
    );
  }

  if (buffer.byteLength > maxSize) {
    throw new AppError(
      ERROR_CODES.UPLOAD_ERROR,
      `File exceeds maximum allowed size (${Math.round(maxSize / (1024 * 1024))} MB).`,
      400,
    );
  }

  const folder = `${baseFolder}/${sanitizeFolder(section)}`;

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        overwrite: false,
        unique_filename: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              ERROR_CODES.UPLOAD_ERROR,
              error?.message ?? 'Cloudinary upload failed',
              502,
            ),
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
          resourceType,
        });
      },
    );

    stream.end(buffer);
  });
}

/**
 * Uploads a sanitized LinkedIn post image buffer to Cloudinary under
 * `<baseFolder>/linkedin/posts/{year}/{month}` with post tags.
 */
export async function uploadLinkedinPostImageBuffer(
  buffer: Buffer,
  year: number,
  month: number,
  tags: string[] = [],
): Promise<CloudinaryUploadResult> {
  const baseFolder = configureCloudinary();
  const monthStr = String(month).padStart(2, '0');
  const folder = `${baseFolder}/linkedin/posts/${year}/${monthStr}`;

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        overwrite: false,
        unique_filename: true,
        tags,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              ERROR_CODES.UPLOAD_ERROR,
              error?.message ?? 'Cloudinary LinkedIn post image upload failed',
              502,
            ),
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
          resourceType: 'image',
        });
      },
    );
    stream.end(buffer);
  });
}

/**
 * Returns true when all Cloudinary environment credentials are present.
 */
export function isCloudinaryConfigured(): boolean {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = getEnv();
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

/**
 * Deletes an uploaded Cloudinary asset by its publicId.
 */
export async function deleteAsset(
  publicId: string,
  resourceType: 'image' | 'video' | 'raw' = 'image',
): Promise<void> {
  configureCloudinary();
  if (!publicId.trim()) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'publicId is required', 400);
  }
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}

/**
 * Replaces an existing Cloudinary asset in-place using its exact publicId (keeping URL stable).
 */
export async function replaceAsset(
  publicId: string,
  buffer: Buffer,
  mimeType: string,
): Promise<CloudinaryUploadResult> {
  configureCloudinary();
  let resourceType: 'image' | 'video' | 'raw';
  let maxSize: number;

  if (ALLOWED_IMAGE_MIME.has(mimeType)) {
    resourceType = 'image';
    maxSize = MAX_IMAGE_BYTES;
  } else if (ALLOWED_VIDEO_MIME.has(mimeType)) {
    resourceType = 'video';
    maxSize = MAX_VIDEO_BYTES;
  } else if (ALLOWED_DOC_MIME.has(mimeType)) {
    resourceType = 'raw';
    maxSize = MAX_PDF_BYTES;
  } else {
    throw new AppError(ERROR_CODES.UPLOAD_ERROR, `Unsupported replacement file type: ${mimeType}`, 400);
  }

  if (buffer.byteLength > maxSize) {
    throw new AppError(
      ERROR_CODES.UPLOAD_ERROR,
      `File exceeds maximum allowed size (${Math.round(maxSize / (1024 * 1024))} MB).`,
      400,
    );
  }

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: resourceType,
        overwrite: true,
        invalidate: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              ERROR_CODES.UPLOAD_ERROR,
              error?.message ?? 'Cloudinary replacement failed',
              502,
            ),
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
          resourceType,
        });
      },
    );
    stream.end(buffer);
  });
}

/**
 * Updates tags on a Cloudinary asset.
 */
export async function updateCloudinaryTags(
  publicId: string,
  tags: string[],
  resourceType: 'image' | 'video' | 'raw' = 'image',
): Promise<void> {
  if (!isCloudinaryConfigured()) return;
  configureCloudinary();
  await cloudinary.uploader.explicit(publicId, {
    type: 'upload',
    resource_type: resourceType,
    tags: tags.join(','),
  });
}

/**
 * Uploads a serialized JSON backup snapshot to Cloudinary raw storage under `<baseFolder>/backups`.
 */
export async function uploadRawJsonBackup(
  jsonText: string,
  fileSlug: string,
): Promise<{ url: string; publicId: string; bytes: number }> {
  const baseFolder = configureCloudinary();
  const buffer = Buffer.from(jsonText, 'utf8');
  const safeName = fileSlug.replace(/[^a-z0-9-_]/gi, '-').slice(0, 80) || 'backup';

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${baseFolder}/backups`,
        public_id: `${safeName}.json`,
        resource_type: 'raw',
        overwrite: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              ERROR_CODES.UPLOAD_ERROR,
              error?.message ?? 'Cloudinary raw backup upload failed',
              502,
            ),
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          bytes: result.bytes ?? buffer.byteLength,
        });
      },
    );
    stream.end(buffer);
  });
}
