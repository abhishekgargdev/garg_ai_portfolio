'use client';

import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  LayoutGrid,
  Monitor,
  Search,
  Smartphone,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { resolveNavIcon } from '@/components/public/nav/nav-icons';
import { ScrollProgressRing } from '@/components/public/nav/scroll-progress-ring';
import {
  computePriorityOverflow,
  resolveDockItems,
  resolveVisibleNavItems,
} from '@/lib/navigation/filter';
import { cn } from '@/lib/utils';
import type { NavigationConfig } from '@/types/navigation';

interface SettingsNavigationPreviewProps {
  siteName: string;
  config: NavigationConfig;
}

/**
 * Live interactive preview rendered inside the Admin Navigation Settings tab
 * demonstrating both Desktop (1280px) and Mobile (375px) layouts in real time.
 */
export function SettingsNavigationPreview({
  siteName,
  config,
}: SettingsNavigationPreviewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  const visibleItems = useMemo(
    () => resolveVisibleNavItems(config, { isHome: true, publicCalendarEnabled: true }),
    [config],
  );

  const { primary, overflow } = useMemo(() => {
    const widths: Record<string, number> = {};
    visibleItems.forEach((item) => {
      widths[item.key] = Math.max(68, item.label.length * 8 + 26);
    });
    return computePriorityOverflow(visibleItems, widths, 480, {
      maxPrimaryItems: config.maxPrimaryItems,
      moreButtonWidth: 74,
      gapPx: 6,
    });
  }, [visibleItems, config.maxPrimaryItems]);

  const dockItems = useMemo(() => resolveDockItems(visibleItems), [visibleItems]);
  const activeItem = visibleItems[0] ?? null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Live Navigation Preview
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Inspect how priority links, More overflow, and mobile dock adapt to your config.
          </p>
        </div>

        <div className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              viewport === 'desktop'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              viewport === 'mobile'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mobile (375px)</span>
          </button>
        </div>
      </div>

      {viewport === 'desktop' ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <div
            className={cn(
              'mx-auto flex h-13 items-center justify-between gap-2 border border-[var(--border-strong)] bg-[var(--bg-glass)] px-3 backdrop-blur-xl',
              config.navStyle === 'island' ? 'rounded-full' : 'rounded-[var(--radius-md)]',
            )}
          >
            <div className="flex shrink-0 items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full accent-gradient-bg text-xs font-bold text-[var(--text-on-accent)]">
                {siteName.slice(0, 1).toUpperCase()}
              </span>
              {config.navStyle === 'island' && activeItem ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                  {config.showProgressRing ? <ScrollProgressRing progress={0.42} size={14} /> : null}
                  <span>{activeItem.label}</span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-[var(--text-primary)]">{siteName}</span>
              )}
            </div>

            <div className="flex min-w-0 items-center gap-1 overflow-hidden">
              {primary.map((item, idx) => (
                <span
                  key={item.key}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                    idx === 0
                      ? 'border border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {item.label}
                </span>
              ))}
              {overflow.length > 0 ? (
                <span className="rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-muted)] whitespace-nowrap">
                  More ({overflow.length})
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              {config.showCommandPalette ? (
                <span className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-muted)]">
                  <Search className="h-3 w-3" aria-hidden="true" />
                  <span>⌘K</span>
                </span>
              ) : null}
              <span className="inline-flex h-8 items-center gap-1 rounded-full accent-gradient-bg px-3 text-xs font-semibold text-[var(--text-on-accent)] whitespace-nowrap">
                <span>{config.ctaLabel}</span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <Badge variant="neutral">Style: {config.navStyle}</Badge>
            <Badge variant="neutral">Primary inline: {primary.length}</Badge>
            <Badge variant="neutral">Overflow: {overflow.length}</Badge>
            {config.showDotRail ? <Badge variant="success">Dot Rail On</Badge> : null}
          </div>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[360px] flex-col justify-between rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 min-h-[210px]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full accent-gradient-bg text-[10px] font-bold text-[var(--text-on-accent)]">
                {siteName.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-semibold text-[var(--text-primary)]">{siteName}</span>
            </div>
            {activeItem ? (
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                {activeItem.label}
              </span>
            ) : null}
          </div>

          <p className="py-5 text-center text-[11px] text-[var(--text-muted)]">
            Mobile bottom dock ({dockItems.length} pinned + More sheet)
          </p>

          <div className="grid grid-cols-5 gap-1 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-glass)] p-1.5">
            {dockItems.map((item, idx) => {
              const Icon = resolveNavIcon(item.icon);
              return (
                <div
                  key={item.key}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] py-1.5 text-[9px] font-medium',
                    idx === 0
                      ? 'border border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-teal)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                </div>
              );
            })}
            <div className="flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] py-1.5 text-[9px] font-medium text-[var(--text-muted)]">
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>More</span>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
