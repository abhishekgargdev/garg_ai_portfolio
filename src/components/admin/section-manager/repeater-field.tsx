'use client';

import { useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { SectionFieldRenderer } from '@/components/admin/section-manager/section-field-renderer';
import type { FieldConfig } from '@/types/section';

export interface RepeaterFieldProps {
  field: FieldConfig;
  value: unknown;
  onChange: (next: Record<string, unknown>[]) => void;
  disabled?: boolean;
}

function buildEmptyItem(field: FieldConfig): Record<string, unknown> {
  if (field.defaultItem) {
    return { ...field.defaultItem };
  }
  const obj: Record<string, unknown> = {};
  for (const sub of field.subFields ?? []) {
    obj[sub.name] =
      sub.type === 'switch'
        ? false
        : sub.type === 'tags'
          ? []
          : sub.type === 'number'
            ? 0
            : sub.type === 'select' || sub.type === 'icon'
              ? (sub.options?.[0]?.value ?? '')
              : '';
  }
  return obj;
}

export function RepeaterField({
  field,
  value,
  onChange,
  disabled = false,
}: RepeaterFieldProps) {
  const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});

  const addItem = () => {
    const next = [...items, buildEmptyItem(field)];
    onChange(next);
  };

  const removeItem = (idx: number) => {
    const next = items.filter((_, i) => i !== idx);
    onChange(next);
  };

  const updateItemField = (
    idx: number,
    subName: string,
    nextVal: unknown,
    extraPatch?: Record<string, unknown>,
  ) => {
    const next = items.map((row, i) =>
      i === idx ? { ...row, [subName]: nextVal, ...(extraPatch ?? {}) } : row,
    );
    onChange(next);
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= items.length || fromIdx === toIdx) return;
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(next);
  };

  const handleDrop = (targetIdx: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === targetIdx) return;
    moveItem(dragIdx, targetIdx);
    setDragIdx(null);
  };

  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/30 p-4 text-center text-xs text-[var(--text-muted)]">
          No entries added yet. Click &ldquo;Add item&rdquo; below to create one.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((row, idx) => {
            const labelKey = field.itemLabelField ?? field.subFields?.[0]?.name ?? '';
            const rawLabel = labelKey ? row[labelKey] : '';
            const summaryLabel =
              typeof rawLabel === 'string' && rawLabel.trim()
                ? rawLabel.trim()
                : `Item #${idx + 1}`;
            const isCollapsed = Boolean(collapsed[idx]);

            return (
              <div
                key={`${field.name}-${idx}`}
                draggable={!disabled}
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDrop(idx, e)}
                className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="cursor-grab text-[var(--text-muted)]"
                      aria-hidden="true"
                      title="Drag to reorder"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsed((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="flex min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      )}
                      <span className="truncate">{summaryLabel}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      aria-label="Move item up"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === items.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      aria-label="Move item down"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeItem(idx)}
                      aria-label={`Remove ${summaryLabel}`}
                      className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="grid gap-3 p-3.5 sm:grid-cols-2">
                    {(field.subFields ?? []).map((sub) => {
                      if (sub.visibleWhen && !sub.visibleWhen(row)) {
                        return null;
                      }
                      const fullWidth =
                        sub.type === 'textarea' ||
                        sub.type === 'markdown' ||
                        sub.type === 'icon' ||
                        sub.type === 'image' ||
                        sub.type === 'tags';

                      return (
                        <div key={sub.name} className={fullWidth ? 'sm:col-span-2' : undefined}>
                          <SectionFieldRenderer
                            field={{
                              ...sub,
                              name: `${field.name}-${idx}-${sub.name}`,
                            }}
                            value={row[sub.name]}
                            draft={row}
                            onChange={(nextVal, meta) => {
                              if (sub.type === 'image' && typeof nextVal === 'string') {
                                const hasAltField = (field.subFields ?? []).some((f) => f.name === 'alt');
                                const currentAlt = typeof row.alt === 'string' ? row.alt.trim() : '';
                                const extra: Record<string, unknown> = {};
                                if (meta?.publicId !== undefined) {
                                  extra.publicId = meta.publicId;
                                } else if (!nextVal.trim() && 'publicId' in row) {
                                  extra.publicId = '';
                                }
                                if (nextVal.trim() && hasAltField && !currentAlt) {
                                  extra.alt = `Gallery photo #${idx + 1}`;
                                }
                                updateItemField(idx, sub.name, nextVal, extra);
                              } else {
                                updateItemField(idx, sub.name, nextVal);
                              }
                            }}
                            disabled={disabled}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={addItem}
        leftIcon={<Plus className="h-3.5 w-3.5" />}
      >
        Add {field.label.replace(/s$/i, '')}
      </Button>
    </div>
  );
}
