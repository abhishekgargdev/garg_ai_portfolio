export interface CropPosition {
  /** Horizontal focal position from 0 (left) to 100 (right). */
  panX: number;
  /** Vertical focal position from 0 (top) to 100 (bottom). */
  panY: number;
  /** Zoom factor >= 1. */
  zoom: number;
}

export interface NormalizedCropRect {
  /** Normalized width fraction of source image (0..1]. */
  normCropW: number;
  /** Normalized height fraction of source image (0..1]. */
  normCropH: number;
  /** Source rectangle pixel X origin. */
  srcX: number;
  /** Source rectangle pixel Y origin. */
  srcY: number;
  /** Source rectangle pixel width. */
  srcW: number;
  /** Source rectangle pixel height. */
  srcH: number;
  /** Output pixel width. */
  outW: number;
  /** Output pixel height. */
  outH: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes exact normalized and pixel-level crop coordinates for an image inside
 * a target aspect-ratio frame given zoom and percentage pan offsets (0..100).
 */
export function computeNormalizedCropRect(input: {
  imgW: number;
  imgH: number;
  targetRatio: number;
  panX: number;
  panY: number;
  zoom: number;
  maxOutputDimension?: number;
}): NormalizedCropRect {
  const safeImgW = Math.max(1, input.imgW);
  const safeImgH = Math.max(1, input.imgH);
  const safeRatio = Math.max(0.1, input.targetRatio);
  const zoom = clamp(input.zoom || 1, 1, 4);
  const panX = clamp(input.panX ?? 50, 0, 100);
  const panY = clamp(input.panY ?? 50, 0, 100);
  const maxDim = input.maxOutputDimension ?? 1400;

  const imgRatio = safeImgW / safeImgH;
  const baseNormW = imgRatio >= safeRatio ? (safeImgH * safeRatio) / safeImgW : 1;
  const baseNormH = imgRatio >= safeRatio ? 1 : safeImgW / (safeImgH * safeRatio);

  const normCropW = clamp(baseNormW / zoom, 0.05, 1);
  const normCropH = clamp(baseNormH / zoom, 0.05, 1);

  const srcW = safeImgW * normCropW;
  const srcH = safeImgH * normCropH;
  const srcX = (safeImgW - srcW) * (panX / 100);
  const srcY = (safeImgH - srcH) * (panY / 100);

  let outW = Math.round(srcW);
  let outH = Math.round(srcH);
  if (outW >= outH && outW > maxDim) {
    outW = maxDim;
    outH = Math.max(1, Math.round(maxDim / safeRatio));
  } else if (outH > outW && outH > maxDim) {
    outH = maxDim;
    outW = Math.max(1, Math.round(maxDim * safeRatio));
  }

  return {
    normCropW,
    normCropH,
    srcX,
    srcY,
    srcW,
    srcH,
    outW: Math.max(1, outW),
    outH: Math.max(1, outH),
  };
}

/**
 * Renders the user-selected visible region of an image onto an HTML canvas
 * and returns a clean File ready for multipart upload.
 */
export async function renderCroppedImageFile(params: {
  image: HTMLImageElement;
  filename: string;
  mimeType?: string;
  targetRatio: number;
  panX: number;
  panY: number;
  zoom: number;
}): Promise<File> {
  const rect = computeNormalizedCropRect({
    imgW: params.image.naturalWidth,
    imgH: params.image.naturalHeight,
    targetRatio: params.targetRatio,
    panX: params.panX,
    panY: params.panY,
    zoom: params.zoom,
  });

  const canvas = document.createElement('canvas');
  canvas.width = rect.outW;
  canvas.height = rect.outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas image processor.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    params.image,
    rect.srcX,
    rect.srcY,
    rect.srcW,
    rect.srcH,
    0,
    0,
    rect.outW,
    rect.outH,
  );

  const outputType =
    params.mimeType === 'image/png' || params.mimeType === 'image/webp'
      ? params.mimeType
      : 'image/jpeg';

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, outputType, 0.92);
  });

  if (!blob) {
    throw new Error('Unable to export cropped image.');
  }

  const ext = outputType === 'image/png' ? 'png' : outputType === 'image/webp' ? 'webp' : 'jpg';
  const baseName = params.filename.replace(/\.[^/.]+$/, '') || 'portrait';
  return new File([blob], `${baseName}-framed.${ext}`, { type: outputType });
}
