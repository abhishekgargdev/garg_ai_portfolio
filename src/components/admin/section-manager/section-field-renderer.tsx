'use client';

import { useState } from 'react';
import { CheckCircle2, Link2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { slugify } from '@/lib/utils';
import type { FieldConfig } from '@/types/section';
import {
  Button,
  FormField,
  ImageUploader,
  Input,
  RichTextEditor,
  Select,
  Switch,
  TagInput,
  Textarea,
} from '@/components/ui';
import { IconPickerField } from '@/components/admin/section-manager/icon-picker-field';
import { MediaFileUploader } from '@/components/admin/section-manager/media-file-uploader';
import { RepeaterField } from '@/components/admin/section-manager/repeater-field';

export interface SectionFieldRendererProps {
  field: FieldConfig;
  value: unknown;
  onChange: (next: unknown, meta?: { publicId?: string }) => void;
  draft?: Record<string, unknown>;
  sectionKey?: string;
  itemId?: string;
  error?: string;
  disabled?: boolean;
}

export function SectionFieldRenderer({
  field,
  value,
  onChange,
  draft,
  sectionKey,
  itemId,
  error,
  disabled = false,
}: SectionFieldRendererProps) {
  const fieldId = `section-field-${field.name}`;
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');

  if (field.visibleWhen && draft && !field.visibleWhen(draft)) {
    return null;
  }

  if (field.type === 'switch') {
    return (
      <div className="pt-1">
        <Switch
          id={fieldId}
          checked={Boolean(value)}
          onChange={(checked) => onChange(checked)}
          label={field.label}
          description={field.hint}
          disabled={disabled}
        />
      </div>
    );
  }

  const checkSlugUnique = async (slugToCheck: string) => {
    if (!sectionKey || !slugToCheck.trim()) return;
    setSlugStatus('checking');
    try {
      const res = await apiClient.get<{ slug: string; available: boolean }>(
        API_ROUTES.ADMIN_SECTION_CHECK_SLUG(sectionKey, slugToCheck, itemId),
      );
      setSlugStatus(res.data.available ? 'available' : 'taken');
    } catch {
      setSlugStatus('idle');
    }
  };

  const handleAutoSlug = () => {
    if (!field.slugFrom || !draft) return;
    const source = draft[field.slugFrom];
    if (typeof source !== 'string' || !source.trim()) return;
    const generated = slugify(source);
    onChange(generated);
    void checkSlugUnique(generated);
  };

  return (
    <FormField
      label={field.label}
      htmlFor={fieldId}
      required={field.required}
      hint={field.hint}
      error={error}
    >
      {field.type === 'textarea' ? (
        <Textarea
          id={fieldId}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          hasError={Boolean(error)}
          disabled={disabled}
        />
      ) : field.type === 'markdown' ? (
        <RichTextEditor
          value={typeof value === 'string' ? value : ''}
          onChange={(val) => onChange(val)}
          placeholder={field.placeholder}
          disabled={disabled}
        />
      ) : field.type === 'select' ? (
        <Select
          id={fieldId}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          options={field.options ?? []}
          placeholder={field.placeholder}
          hasError={Boolean(error)}
          disabled={disabled}
        />
      ) : field.type === 'tags' ? (
        <TagInput
          value={Array.isArray(value) ? (value as string[]) : []}
          onChange={(next) => onChange(next)}
          placeholder={field.placeholder}
          disabled={disabled}
        />
      ) : field.type === 'image' ? (
        <ImageUploader
          value={typeof value === 'string' ? value : ''}
          onChange={(url, publicId) => onChange(url, { publicId })}
          folder={field.folder}
          disabled={disabled}
        />
      ) : field.type === 'image-meta' ? (
        (() => {
          const metaVal =
            value && typeof value === 'object' && !Array.isArray(value)
              ? (value as { url?: unknown; publicId?: unknown; alt?: unknown; caption?: unknown })
              : null;
          const imgUrl = typeof metaVal?.url === 'string' ? metaVal.url : '';
          const imgPublicId = typeof metaVal?.publicId === 'string' ? metaVal.publicId : '';
          const imgAlt = typeof metaVal?.alt === 'string' ? metaVal.alt : '';
          const imgCaption = typeof metaVal?.caption === 'string' ? metaVal.caption : '';
          const fallbackAlt =
            typeof draft?.title === 'string' && draft.title.trim()
              ? draft.title.trim()
              : 'Milestone photo';

          return (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-3.5">
              <ImageUploader
                value={imgUrl}
                onChange={(nextUrl, nextPublicId) => {
                  const trimmed = nextUrl.trim();
                  if (!trimmed) {
                    onChange(null);
                    return;
                  }
                  onChange({
                    url: trimmed,
                    publicId: nextPublicId ?? imgPublicId,
                    alt: imgAlt.trim() || fallbackAlt,
                    caption: imgCaption,
                  });
                }}
                folder={field.folder}
                disabled={disabled}
              />

              {imgUrl && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Alt Text" htmlFor={`${fieldId}-alt`} required>
                    <Input
                      id={`${fieldId}-alt`}
                      type="text"
                      value={imgAlt}
                      onChange={(e) =>
                        onChange({
                          url: imgUrl,
                          publicId: imgPublicId,
                          alt: e.target.value,
                          caption: imgCaption,
                        })
                      }
                      placeholder="Describe this photo for accessibility"
                      disabled={disabled}
                    />
                  </FormField>
                  <FormField label="Caption (optional)" htmlFor={`${fieldId}-caption`}>
                    <Input
                      id={`${fieldId}-caption`}
                      type="text"
                      value={imgCaption}
                      onChange={(e) =>
                        onChange({
                          url: imgUrl,
                          publicId: imgPublicId,
                          alt: imgAlt,
                          caption: e.target.value,
                        })
                      }
                      placeholder="Short editorial caption"
                      disabled={disabled}
                    />
                  </FormField>
                </div>
              )}
            </div>
          );
        })()
      ) : field.type === 'video' || field.type === 'file' ? (
        <MediaFileUploader
          kind={field.type}
          value={typeof value === 'string' ? value : ''}
          onChange={(url) => onChange(url)}
          folder={field.folder}
          accept={field.accept}
          disabled={disabled}
        />
      ) : field.type === 'icon' ? (
        <IconPickerField
          value={typeof value === 'string' ? value : ''}
          onChange={(next) => onChange(next)}
          options={field.options}
          disabled={disabled}
        />
      ) : field.type === 'repeater' ? (
        <RepeaterField
          field={field}
          value={value}
          onChange={(next) => onChange(next)}
          disabled={disabled}
        />
      ) : field.type === 'json' ? (
        <Textarea
          id={fieldId}
          rows={6}
          value={typeof value === 'string' ? value : JSON.stringify(value ?? {}, null, 2)}
          onChange={(e) => {
            try {
              onChange(JSON.parse(e.target.value));
            } catch {
              onChange(e.target.value);
            }
          }}
          hasError={Boolean(error)}
          disabled={disabled}
        />
      ) : field.slugFrom ? (
        <div className="space-y-1.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1">
              <Input
                id={fieldId}
                type="text"
                value={typeof value === 'string' ? value : ''}
                onChange={(e) => {
                  setSlugStatus('idle');
                  onChange(e.target.value);
                }}
                onBlur={(e) => {
                  if (e.target.value.trim()) {
                    void checkSlugUnique(e.target.value);
                  }
                }}
                placeholder={field.placeholder}
                hasError={Boolean(error) || slugStatus === 'taken'}
                disabled={disabled}
                leftAdornment={<Link2 className="h-3.5 w-3.5" />}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={handleAutoSlug}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Generate
            </Button>
          </div>
          {slugStatus === 'checking' && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin" /> Checking slug availability...
            </p>
          )}
          {slugStatus === 'available' && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--status-success)]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Slug is unique and available
            </p>
          )}
          {slugStatus === 'taken' && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--status-danger)]">
              <XCircle className="h-3.5 w-3.5" /> This slug is already used by another entry
            </p>
          )}
        </div>
      ) : (
        <Input
          id={fieldId}
          type={
            field.type === 'number'
              ? 'number'
              : field.type === 'url'
                ? 'url'
                : field.type === 'date'
                  ? 'date'
                  : 'text'
          }
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => {
            if (field.type === 'number') {
              onChange(e.target.value === '' ? '' : Number(e.target.value));
            } else {
              onChange(e.target.value);
            }
          }}
          placeholder={field.placeholder}
          hasError={Boolean(error)}
          disabled={disabled}
        />
      )}
    </FormField>
  );
}
