'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { ExternalLink, FileText, Film, Trash2, Upload } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button, Input, useToast } from '@/components/ui';

export interface MediaFileUploaderProps {
  kind: 'video' | 'file';
  value: string;
  onChange: (url: string, publicId?: string) => void;
  folder?: string;
  accept?: string;
  disabled?: boolean;
}

interface UploadPayload {
  url: string;
  publicId: string;
}

export function MediaFileUploader({
  kind,
  value,
  onChange,
  folder = 'general',
  accept,
  disabled = false,
}: MediaFileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const defaultAccept =
    kind === 'video'
      ? 'video/mp4,video/webm,video/quicktime'
      : 'application/pdf,.pdf,.doc,.docx';

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setProgress(25);
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev < 88 ? prev + 12 : prev));
    }, 240);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('section', folder);
      const res = await apiClient.post<UploadPayload>(API_ROUTES.ADMIN_UPLOAD, formData);
      setProgress(100);
      onChange(res.data.url, res.data.publicId);
      toast({
        variant: 'success',
        title: kind === 'video' ? 'Video uploaded' : 'File uploaded',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload file',
      });
    } finally {
      window.clearInterval(timer);
      setUploading(false);
      window.setTimeout(() => setProgress(0), 400);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept ?? defaultAccept}
        disabled={disabled || uploading}
        onChange={handleFile}
        className="hidden"
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <Input
            type="url"
            value={value}
            disabled={disabled || uploading}
            onChange={(e) => onChange(e.target.value)}
            placeholder={kind === 'video' ? 'https://.../demo.mp4' : 'https://.../resume.pdf'}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={uploading}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            leftIcon={<Upload className="h-3.5 w-3.5" />}
          >
            {value ? 'Replace' : 'Upload'}
          </Button>
          {value && (
            <>
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Open uploaded file"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onChange('', '')}
                aria-label="Remove file"
              >
                <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
              </Button>
            </>
          )}
        </div>
      </div>

      {uploading && (
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full bg-gradient-to-r from-[#14B8A6] to-[#0EA5E9] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-muted)] tabular-numerals">
            Uploading... {progress}%
          </p>
        </div>
      )}

      {value && kind === 'video' && (
        <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-black/40">
          <video src={value} controls className="max-h-48 w-full object-contain" />
        </div>
      )}

      {value && kind === 'file' && (
        <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs text-[var(--text-secondary)]">
          <FileText className="h-4 w-4 shrink-0 text-[var(--accent-solid)]" />
          <span className="truncate">{value}</span>
        </div>
      )}

      {!value && (
        <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          {kind === 'video' ? <Film className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
          <span>
            {kind === 'video'
              ? 'Upload MP4/WebM or paste a hosted video URL.'
              : 'Upload a PDF document or paste a public download URL.'}
          </span>
        </p>
      )}
    </div>
  );
}
