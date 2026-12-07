'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Image from 'next/image';
import {
  Check,
  Crop,
  ImagePlus,
  Move,
  RotateCcw,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { computeNormalizedCropRect, renderCroppedImageFile } from '@/lib/image-crop';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

export interface ImageUploaderProps {
  value: string;
  onChange: (url: string, publicId?: string) => void;
  folder?: string;
  accept?: string;
  disabled?: boolean;
  className?: string;
}

interface UploadPayload {
  url: string;
  publicId: string;
}

type FramePresetId = 'circle' | 'square' | 'landscape' | 'card' | 'original';

interface CropEditorSession {
  previewUrl: string;
  isObjectUrl: boolean;
  sourceFile: File | null;
  filename: string;
  mimeType: string;
}

const FRAME_PRESETS: Array<{ id: FramePresetId; label: string; ratio: number | null; circular?: boolean }> = [
  { id: 'circle', label: 'Portrait Circle', ratio: 1, circular: true },
  { id: 'square', label: '1:1 Square', ratio: 1 },
  { id: 'landscape', label: '16:9 Wide', ratio: 16 / 9 },
  { id: 'card', label: '4:3 Card', ratio: 4 / 3 },
  { id: 'original', label: 'Original', ratio: null },
];

export function ImageUploader({
  value,
  onChange,
  folder = 'general',
  accept = 'image/jpeg,image/png,image/webp,image/avif,image/gif',
  disabled = false,
  className,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [publicId, setPublicId] = useState<string | undefined>(undefined);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const defaultPreset: FramePresetId =
    folder === 'profile' || folder === 'avatar' ? 'circle' : 'landscape';

  const [cropSession, setCropSession] = useState<CropEditorSession | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1200, h: 900 });
  const [preset, setPreset] = useState<FramePresetId>(defaultPreset);
  const [panX, setPanX] = useState(50);
  const [panY, setPanY] = useState(20);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    return () => {
      if (cropSession?.isObjectUrl) {
        URL.revokeObjectURL(cropSession.previewUrl);
      }
    };
  }, [cropSession]);

  const activePreset = useMemo(
    () => FRAME_PRESETS.find((item) => item.id === preset) ?? FRAME_PRESETS[0],
    [preset],
  );

  const targetRatio = useMemo(() => {
    if (activePreset.ratio !== null) return activePreset.ratio;
    return naturalSize.w > 0 && naturalSize.h > 0 ? naturalSize.w / naturalSize.h : 16 / 9;
  }, [activePreset.ratio, naturalSize.h, naturalSize.w]);

  const cropRect = useMemo(
    () =>
      computeNormalizedCropRect({
        imgW: naturalSize.w,
        imgH: naturalSize.h,
        targetRatio,
        panX,
        panY,
        zoom,
      }),
    [naturalSize.h, naturalSize.w, panX, panY, targetRatio, zoom],
  );

  const closeCropModal = () => {
    setCropSession((prev) => {
      if (prev?.isObjectUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
  };

  const uploadPreparedFile = async (fileToUpload: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', fileToUpload);
      formData.append('section', folder);

      const res = await apiClient.post<UploadPayload>(API_ROUTES.ADMIN_UPLOAD, formData);
      setFailedSrc(null);
      setPublicId(res.data.publicId);
      onChange(res.data.url, res.data.publicId);
      closeCropModal();
      toast({ variant: 'success', title: 'Asset uploaded to Cloudinary' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload file',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      await uploadPreparedFile(file);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setPreset(defaultPreset);
    setPanX(50);
    setPanY(20);
    setZoom(1);
    setCropSession({
      previewUrl,
      isObjectUrl: true,
      sourceFile: file,
      filename: file.name,
      mimeType: file.type,
    });
  };

  const handleOpenExistingAdjust = () => {
    if (!value) return;
    setPreset(defaultPreset);
    setPanX(50);
    setPanY(20);
    setZoom(1);
    setCropSession({
      previewUrl: value,
      isObjectUrl: false,
      sourceFile: null,
      filename: 'adjusted-image.jpg',
      mimeType: 'image/jpeg',
    });
  };

  const handleApplyCropAndUpload = async () => {
    if (!cropSession) return;
    setUploading(true);
    try {
      const loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new window.Image();
        if (!cropSession.previewUrl.startsWith('blob:')) {
          img.crossOrigin = 'anonymous';
        }
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Unable to load image pixels for cropping.'));
        img.src = cropSession.previewUrl;
      });

      const croppedFile = await renderCroppedImageFile({
        image: loadedImg,
        filename: cropSession.filename,
        mimeType: cropSession.mimeType,
        targetRatio,
        panX,
        panY,
        zoom,
      });

      await uploadPreparedFile(croppedFile);
    } catch (err) {
      setUploading(false);
      toast({
        variant: 'error',
        title: 'Unable to frame image',
        description:
          err instanceof Error
            ? err.message
            : 'Replace with a local image file to adjust its framing.',
      });
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const container = frameRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !container) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const overflowRatioX = Math.max(0.25, 1 / cropRect.normCropW - 1);
    const overflowRatioY = Math.max(0.25, 1 / cropRect.normCropH - 1);

    const nextPanX = drag.startPanX - (dx / (width * overflowRatioX)) * 100;
    const nextPanY = drag.startPanY - (dy / (height * overflowRatioY)) * 100;

    setPanX(Math.min(100, Math.max(0, Math.round(nextPanX))));
    setPanY(Math.min(100, Math.max(0, Math.round(nextPanY))));
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const handleRemove = async () => {
    if (publicId) {
      try {
        await apiClient.delete(API_ROUTES.ADMIN_UPLOAD, { publicId, resourceType: 'image' });
      } catch {
        // Still clear form value even if remote deletion fails
      }
    }
    setPublicId(undefined);
    onChange('', undefined);
  };

  const previewWidthPct = (1 / cropRect.normCropW) * 100;
  const previewHeightPct = (1 / cropRect.normCropH) * 100;
  const previewLeftPct = -((1 / cropRect.normCropW - 1) * panX);
  const previewTopPct = -((1 / cropRect.normCropH - 1) * panY);

  return (
    <div className={cn('space-y-3', className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        onChange={handleFile}
        className="hidden"
      />

      {value ? (
        <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <div className="relative aspect-video w-full">
            {failedSrc === value ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-[var(--text-muted)]">
                <ImagePlus className="h-5 w-5 opacity-60" />
                <span>Unable to render image preview for this URL</span>
              </div>
            ) : (
              <Image
                key={value}
                src={value}
                alt="Uploaded media preview"
                fill
                unoptimized
                referrerPolicy="no-referrer"
                className="object-cover"
                onError={() => setFailedSrc(value)}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-muted)]">{value}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled || uploading}
                onClick={handleOpenExistingAdjust}
                leftIcon={<Crop className="h-3.5 w-3.5" />}
              >
                Adjust
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                isLoading={uploading}
                onClick={() => inputRef.current?.click()}
                leftIcon={<Upload className="h-3.5 w-3.5" />}
              >
                Replace
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled || uploading}
                onClick={handleRemove}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-8 text-center transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-elevated)]/60 disabled:opacity-60 cursor-pointer"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
            <ImagePlus className="h-5 w-5" />
          </span>
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {uploading ? 'Uploading to Cloudinary...' : 'Click to upload media'}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            JPEG, PNG, WebP, AVIF or GIF · Adjust visible face position before saving
          </span>
        </button>
      )}

      <Modal
        open={Boolean(cropSession)}
        onClose={() => {
          if (!uploading) closeCropModal();
        }}
        title="Adjust Visible Area & Face Position"
        description="Drag the photo or use the controls below so your face and key subject stay centered inside the frame."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={uploading}
              onClick={closeCropModal}
            >
              Cancel
            </Button>
            {cropSession?.sourceFile && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploading}
                onClick={() => {
                  if (cropSession.sourceFile) {
                    void uploadPreparedFile(cropSession.sourceFile);
                  }
                }}
              >
                Upload Original
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={uploading}
              onClick={() => void handleApplyCropAndUpload()}
              leftIcon={<Check className="h-4 w-4" />}
            >
              Apply &amp; Upload
            </Button>
          </>
        }
      >
        {cropSession && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {FRAME_PRESETS.map((item) => {
                  const active = preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPreset(item.id)}
                      className={cn(
                        'rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--accent-teal)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setPanX(50);
                    setPanY(15);
                  }}
                >
                  Top / Face
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setPanX(50);
                    setPanY(50);
                  }}
                >
                  Center
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setPanX(50);
                    setPanY(20);
                    setZoom(1);
                  }}
                  leftIcon={<RotateCcw className="h-3 w-3" />}
                >
                  Reset
                </Button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div
                ref={frameRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ aspectRatio: String(targetRatio) }}
                className={cn(
                  'relative w-full max-w-[340px] select-none overflow-hidden border-2 border-[var(--accent-teal)]/70 bg-[var(--bg-surface)] shadow-[var(--shadow-glow)] touch-none cursor-grab active:cursor-grabbing',
                  activePreset.circular ? 'rounded-full' : 'rounded-[var(--radius-md)]',
                  targetRatio > 1.2 && 'max-w-[460px]',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cropSession.previewUrl}
                  alt="Frame preview"
                  draggable={false}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                      setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                    }
                  }}
                  style={{
                    position: 'absolute',
                    width: `${previewWidthPct}%`,
                    height: `${previewHeightPct}%`,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    left: `${previewLeftPct}%`,
                    top: `${previewTopPct}%`,
                  }}
                />
                <div className="pointer-events-none absolute inset-0 border border-white/15" />
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Move className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                Drag inside the frame to reposition · Output {cropRect.outW}×{cropRect.outH}px
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5" /> Zoom
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">{zoom.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[var(--accent-teal)]"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>Horizontal</span>
                  <span className="font-mono text-[var(--text-muted)]">{panX}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={panX}
                  onChange={(e) => setPanX(Number(e.target.value))}
                  className="w-full accent-[var(--accent-teal)]"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>Vertical (Face)</span>
                  <span className="font-mono text-[var(--text-muted)]">{panY}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={panY}
                  onChange={(e) => setPanY(Number(e.target.value))}
                  className="w-full accent-[var(--accent-teal)]"
                />
              </label>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
