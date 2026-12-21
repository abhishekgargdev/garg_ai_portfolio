'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Link2, Loader2, Sparkles, Wand2, XCircle } from 'lucide-react';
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

interface JsonFieldTextareaProps {
  id: string;
  value: unknown;
  onChange: (next: unknown) => void;
  hasError: boolean;
  disabled: boolean;
}

function serializeJsonValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val === undefined) return '[]';
  return JSON.stringify(val, null, 2);
}

function JsonFieldTextarea({
  id,
  value,
  onChange,
  hasError,
  disabled,
}: JsonFieldTextareaProps) {
  const [text, setText] = useState<string>(() => serializeJsonValue(value));
  const [syntaxError, setSyntaxError] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) return;
    const nextSerialized = serializeJsonValue(value);
    try {
      if (typeof value !== 'string') {
        const currentParsed = JSON.parse(text);
        if (JSON.stringify(currentParsed) === JSON.stringify(value)) {
          return;
        }
      }
    } catch {
      // Fall through to sync external reset
    }
    if (nextSerialized !== text) {
      setText(nextSerialized);
      setSyntaxError(null);
    }
  }, [value, isFocused, text]);

  const handleTextChange = (nextText: string) => {
    setText(nextText);
    const trimmed = nextText.trim();
    if (!trimmed) {
      setSyntaxError('Enter valid JSON (e.g., [] or {})');
      onChange(nextText);
      return;
    }
    try {
      const parsed: unknown = JSON.parse(nextText);
      setSyntaxError(null);
      onChange(parsed);
    } catch (err) {
      setSyntaxError(err instanceof Error ? err.message : 'Invalid JSON syntax');
      onChange(nextText);
    }
  };

  const handleFormat = () => {
    try {
      const parsed: unknown = JSON.parse(text);
      const formatted = JSON.stringify(parsed, null, 2);
      setText(formatted);
      setSyntaxError(null);
      onChange(parsed);
    } catch (err) {
      setSyntaxError(err instanceof Error ? err.message : 'Invalid JSON syntax');
    }
  };

  return (
    <div className="space-y-1.5">
      <Textarea
        id={id}
        rows={6}
        value={text}
        spellCheck={false}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={(e) => handleTextChange(e.target.value)}
        hasError={hasError || Boolean(syntaxError)}
        disabled={disabled}
        className="font-mono text-xs leading-relaxed"
      />
      <div className="flex items-center justify-between gap-2">
        {syntaxError ? (
          <p className="text-xs text-[var(--status-danger)]">JSON error: {syntaxError}</p>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">Valid JSON</span>
        )}
        <button
          type="button"
          disabled={disabled || Boolean(syntaxError)}
          onClick={handleFormat}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
        >
          <Wand2 className="h-3 w-3" aria-hidden="true" />
          <span>Format</span>
        </button>
      </div>
    </div>
  );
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
        <JsonFieldTextarea
          id={fieldId}
          value={value}
          onChange={(next) => onChange(next)}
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
