'use client';

import { useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, RotateCcw } from 'lucide-react';
import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  PORTFOLIO_SECTIONS,
  type PortfolioSectionKey,
} from '@/constants/sections';
import { Button, Switch } from '@/components/ui';

export interface SectionOrderManagerProps {
  order: PortfolioSectionKey[];
  visibility: Record<string, boolean>;
  onChange: (next: {
    sectionOrder: PortfolioSectionKey[];
    sectionVisibility: Record<string, boolean>;
  }) => void;
  disabled?: boolean;
}

/**
 * Drag-to-reorder and visibility toggle controller for public homepage sections.
 */
export function SectionOrderManager({
  order,
  visibility,
  onChange,
  disabled = false,
}: SectionOrderManagerProps) {
  const [draggedKey, setDraggedKey] = useState<PortfolioSectionKey | null>(null);

  const normalizedOrder = Array.from(
    new Set<PortfolioSectionKey>([...order, ...DEFAULT_SECTION_ORDER]),
  );

  const move = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= normalizedOrder.length || fromIdx === toIdx) return;
    const next = [...normalizedOrder];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange({ sectionOrder: next, sectionVisibility: visibility });
  };

  const handleDrop = (targetKey: PortfolioSectionKey, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!draggedKey || draggedKey === targetKey) return;
    const fromIdx = normalizedOrder.indexOf(draggedKey);
    const toIdx = normalizedOrder.indexOf(targetKey);
    setDraggedKey(null);
    move(fromIdx, toIdx);
  };

  const toggleVisibility = (key: PortfolioSectionKey, nextVal: boolean) => {
    onChange({
      sectionOrder: normalizedOrder,
      sectionVisibility: { ...visibility, [key]: nextVal },
    });
  };

  const handleReset = () => {
    onChange({
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
    });
  };

  const visibleCount = normalizedOrder.filter((k) => visibility[k] !== false).length;

  return (
    <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Home Section Order &amp; Visibility
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-numerals">
            Drag sections to reorder the public homepage · {visibleCount} of {normalizedOrder.length}{' '}
            visible
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={handleReset}
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
        >
          Reset order
        </Button>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
        {normalizedOrder.map((key, idx) => {
          const meta = PORTFOLIO_SECTIONS[key];
          const isVisible = visibility[key] !== false;

          return (
            <div
              key={key}
              draggable={!disabled}
              onDragStart={() => setDraggedKey(key)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(key, e)}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]/40"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="cursor-grab text-[var(--text-muted)]"
                  title="Drag to reorder"
                  aria-hidden="true"
                >
                  <GripVertical className="h-4 w-4" />
                </span>
                <span className="w-5 text-xs font-medium text-[var(--text-muted)] tabular-numerals">
                  {idx + 1}.
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {meta?.label ?? key}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {meta?.description ?? key}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={disabled || idx === 0}
                  onClick={() => move(idx, idx - 1)}
                  aria-label={`Move ${meta?.label ?? key} up`}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || idx === normalizedOrder.length - 1}
                  onClick={() => move(idx, idx + 1)}
                  aria-label={`Move ${meta?.label ?? key} down`}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <Switch
                  checked={isVisible}
                  disabled={disabled}
                  onChange={(checked) => toggleVisibility(key, checked)}
                  aria-label={`Toggle ${meta?.label ?? key} visibility on public site`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
