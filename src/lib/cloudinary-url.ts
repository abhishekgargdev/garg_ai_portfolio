/**
 * Pure client-and-server-safe Cloudinary URL helpers.
 * Kept separate from src/lib/cloudinary.ts (which imports Node SDK) so client
 * components can safely apply responsive f_auto/q_auto/w_ transformations.
 */

const CLOUDINARY_HOST = 'res.cloudinary.com';
const IMAGE_UPLOAD_MARKER = '/image/upload/';
const RAW_OR_IMAGE_UPLOAD_MARKER = '/upload/';

export interface CloudinaryTransformOptions {
  width?: number;
  quality?: 'auto' | number;
  format?: 'auto' | 'webp' | 'avif';
  crop?: 'fill' | 'limit' | 'thumb';
  gravity?: 'face' | 'auto';
}

/**
 * Checks whether a URL points to Cloudinary's official CDN host over HTTPS.
 */
export function isCloudinaryUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === CLOUDINARY_HOST;
  } catch {
    return false;
  }
}

/**
 * Injects Cloudinary delivery transformations (`f_auto,q_auto,w_<width>...`) into
 * a Cloudinary image URL. Non-Cloudinary URLs (such as local `/images/...` assets)
 * are returned untouched.
 */
export function buildCloudinaryImageUrl(
  src: string,
  options: CloudinaryTransformOptions = {},
): string {
  if (!isCloudinaryUrl(src)) return src;
  const markerIndex = src.indexOf(IMAGE_UPLOAD_MARKER);
  if (markerIndex === -1) return src;

  const format = options.format ?? 'auto';
  const quality = options.quality ?? 'auto';
  const parts = [`f_${format}`, `q_${quality}`];

  if (options.width && Number.isFinite(options.width) && options.width > 0) {
    parts.push(`w_${Math.round(options.width)}`);
  }
  if (options.crop) {
    parts.push(`c_${options.crop}`);
  }
  if (options.gravity) {
    parts.push(`g_${options.gravity}`);
  }

  const transformation = parts.join(',');
  const prefix = src.slice(0, markerIndex + IMAGE_UPLOAD_MARKER.length);
  const remainder = src.slice(markerIndex + IMAGE_UPLOAD_MARKER.length);

  // Replace an existing transformation segment if it already starts with f_auto/q_auto/w_
  const firstSlash = remainder.indexOf('/');
  const firstSegment = firstSlash === -1 ? '' : remainder.slice(0, firstSlash);
  if (/^(f_|q_|w_|c_|g_|dpr_)/.test(firstSegment)) {
    return `${prefix}${transformation}/${remainder.slice(firstSlash + 1)}`;
  }

  return `${prefix}${transformation}/${remainder}`;
}

/**
 * Next.js `<Image loader={...}>` adapter that emits responsive Cloudinary width sets
 * (`f_auto,q_auto,w_<width>,c_fill,g_face`) for portrait photos.
 */
export function cloudinaryPortraitLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  return buildCloudinaryImageUrl(src, {
    width,
    quality: quality ?? 'auto',
    format: 'auto',
    crop: 'fill',
    gravity: 'face',
  });
}

/**
 * Appends Cloudinary `fl_attachment` flag to trigger a clean file download when serving a PDF.
 */
export function buildCloudinaryDownloadUrl(src: string, filenameSlug = 'Abhishek-Garg-Resume'): string {
  if (!isCloudinaryUrl(src)) return src;
  const markerIndex = src.indexOf(RAW_OR_IMAGE_UPLOAD_MARKER);
  if (markerIndex === -1) return src;
  const safeSlug = filenameSlug.replace(/[^a-zA-Z0-9-_]/g, '');
  const flag = safeSlug ? `fl_attachment:${safeSlug}` : 'fl_attachment';
  const prefix = src.slice(0, markerIndex + RAW_OR_IMAGE_UPLOAD_MARKER.length);
  const remainder = src.slice(markerIndex + RAW_OR_IMAGE_UPLOAD_MARKER.length);
  if (remainder.startsWith('fl_attachment')) return src;
  return `${prefix}${flag}/${remainder}`;
}
