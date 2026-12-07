'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import Image from 'next/image';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button } from '@/components/ui/button';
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

export function ImageUploader({
  value,
  onChange,
  folder = 'general',
  accept = 'image/jpeg,image/png,image/webp,image/avif,image/gif',
  disabled = false,
  className,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [publicId, setPublicId] = useState<string | undefined>(undefined);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('section', folder);

      const res = await apiClient.post<UploadPayload>(API_ROUTES.ADMIN_UPLOAD, formData);
      setFailedSrc(null);
      setPublicId(res.data.publicId);
      onChange(res.data.url, res.data.publicId);
      toast({ variant: 'success', title: 'Asset uploaded to Cloudinary' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload file',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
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
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <span className="truncate text-xs text-[var(--text-muted)]">{value}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                isLoading={uploading}
                onClick={() => inputRef.current?.click()}
                leftIcon={<Upload className="h-3.5 w-3.5" />}
              >
                Replace
              </Button>
              <Button
                variant="ghost"
                size="sm"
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
            JPEG, PNG, WebP, AVIF or GIF · Max 10 MB
          </span>
        </button>
      )}
    </div>
  );
}
