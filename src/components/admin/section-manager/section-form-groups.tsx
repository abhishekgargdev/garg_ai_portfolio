'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { SectionFieldRenderer } from '@/components/admin/section-manager/section-field-renderer';
import type { FieldConfig } from '@/types/section';

export interface SectionFormGroupsProps {
  fields: FieldConfig[];
  draft: Record<string, unknown>;
  onChangeField: (name: string, value: unknown) => void;
  fieldErrors: Record<string, string>;
  sectionKey: string;
  itemId?: string;
  disabled?: boolean;
}

interface FieldGroup {
  name: string;
  description?: string;
  fields: FieldConfig[];
}

export function SectionFormGroups({
  fields,
  draft,
  onChangeField,
  fieldErrors,
  sectionKey,
  itemId,
  disabled = false,
}: SectionFormGroupsProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups = useMemo<FieldGroup[]>(() => {
    const hasExplicitGroups = fields.some((f) => Boolean(f.group));
    if (!hasExplicitGroups) {
      return [{ name: '', fields }];
    }

    const ordered: FieldGroup[] = [];
    const lookup = new Map<string, FieldGroup>();
    for (const field of fields) {
      const groupName = field.group ?? 'General';
      let bucket = lookup.get(groupName);
      if (!bucket) {
        bucket = {
          name: groupName,
          description: field.groupDescription,
          fields: [],
        };
        lookup.set(groupName, bucket);
        ordered.push(bucket);
      } else if (!bucket.description && field.groupDescription) {
        bucket.description = field.groupDescription;
      }
      bucket.fields.push(field);
    }
    return ordered;
  }, [fields]);

  if (groups.length === 1 && groups[0].name === '') {
    return (
      <div className="space-y-4">
        {groups[0].fields.map((field) => (
          <SectionFieldRenderer
            key={field.name}
            field={field}
            value={draft[field.name]}
            draft={draft}
            sectionKey={sectionKey}
            itemId={itemId}
            onChange={(next) => onChangeField(field.name, next)}
            error={fieldErrors[field.name]}
            disabled={disabled}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const isClosed = Boolean(collapsed[group.name]);
        const groupErrorCount = group.fields.filter((f) => Boolean(fieldErrors[f.name])).length;

        return (
          <section
            key={group.name}
            className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30"
          >
            <button
              type="button"
              onClick={() =>
                setCollapsed((prev) => ({ ...prev, [group.name]: !prev[group.name] }))
              }
              aria-expanded={!isClosed}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)]/60 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {isClosed ? (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{group.name}</h3>
                  {groupErrorCount > 0 && (
                    <span className="text-xs font-medium text-[var(--status-danger)] tabular-numerals">
                      {groupErrorCount} error(s)
                    </span>
                  )}
                </div>
                {group.description && (
                  <p className="mt-0.5 pl-6 text-xs text-[var(--text-muted)]">
                    {group.description}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-numerals">
                {group.fields.length} field(s)
              </span>
            </button>

            {!isClosed && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-4">
                {group.fields.map((field) => (
                  <SectionFieldRenderer
                    key={field.name}
                    field={field}
                    value={draft[field.name]}
                    draft={draft}
                    sectionKey={sectionKey}
                    itemId={itemId}
                    onChange={(next) => onChangeField(field.name, next)}
                    error={fieldErrors[field.name]}
                    disabled={disabled}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
