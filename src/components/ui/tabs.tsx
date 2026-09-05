'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

export interface TabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  layoutGroupId?: string;
  ariaLabel?: string;
  className?: string;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  layoutGroupId = 'tabs-indicator',
  ariaLabel = 'Section tabs',
  className,
}: TabsProps) {
  const reducedMotion = usePrefersReducedMotion();

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (tabs.length <= 1) return;
    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex >= 0) {
      e.preventDefault();
      const target = tabs[nextIndex];
      if (target) onChange(target.id);
    }
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 overflow-x-auto max-w-full',
        className,
      )}
    >
      {tabs.map((tab, idx) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'relative inline-flex min-h-11 items-center gap-2 whitespace-nowrap shrink-0 rounded-[calc(var(--radius-md)-4px)] px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer',
              isActive
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {isActive &&
              (reducedMotion ? (
                <span className="absolute inset-0 rounded-[inherit] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]" />
              ) : (
                <motion.span
                  layoutId={layoutGroupId}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-[inherit] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]"
                />
              ))}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="tabular-numerals text-[11px] text-[var(--text-muted)]">
                  ({tab.badge})
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
