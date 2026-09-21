'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import {
  CERTIFICATIONS_SECTION_COPY,
  type CertificationSortOption,
} from '@/constants/credentials';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { filterAndSortCertifications, getUniqueIssuers } from '@/lib/credentials';
import { cn } from '@/lib/utils';
import { ScrollReveal } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import { CertificationCard } from '@/components/public/certifications/certification-card';
import { CertificationModal } from '@/components/public/certifications/certification-modal';
import type { CertificationItemData } from '@/types/credentials';

interface CertificationsSectionProps {
  items: CertificationItemData[];
}

/**
 * Certifications showcase with issuer filter controls, newest/oldest date sorting,
 * responsive grid, and fullscreen certificate inspection modal.
 */
export function CertificationsSection({ items }: CertificationsSectionProps) {
  const reduced = usePrefersReducedMotion();
  const [selectedIssuer, setSelectedIssuer] = useState<string>('all');
  const [sortBy, setSortBy] = useState<CertificationSortOption>('newest');
  const [inspectItem, setInspectItem] = useState<CertificationItemData | null>(null);

  const issuers = useMemo(() => getUniqueIssuers(items), [items]);
  const visibleItems = useMemo(
    () => filterAndSortCertifications(items, selectedIssuer, sortBy),
    [items, selectedIssuer, sortBy],
  );

  return (
    <section
      id="certifications"
      aria-label="Certifications"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            eyebrow={CERTIFICATIONS_SECTION_COPY.eyebrow}
            title={CERTIFICATIONS_SECTION_COPY.title}
            subtitle={CERTIFICATIONS_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filter certifications by issuer"
            className="flex flex-wrap items-center gap-2"
          >
            {[
              { value: 'all', label: 'All Issuers', count: items.length },
              ...issuers.map((entry) => ({
                value: entry.issuer,
                label: entry.issuer,
                count: entry.count,
              })),
            ].map((option) => {
              const isActive = selectedIssuer === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedIssuer(option.value)}
                  className={cn(
                    'relative inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                    isActive
                      ? 'border-transparent text-[#050A14]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/40 hover:text-[var(--text-primary)]',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="cert-issuer-filter"
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 360, damping: 30 }
                      }
                      className="absolute inset-0 rounded-[var(--radius-md)] bg-accent-gradient"
                    />
                  )}
                  <span className="relative z-10">{option.label}</span>
                  <span
                    className={cn(
                      'relative z-10 text-[11px] tabular-nums',
                      isActive ? 'text-[#050A14]/75' : 'text-[var(--text-muted)]',
                    )}
                  >
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSortBy((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            aria-label={`Sort certifications by date, currently ${sortBy === 'newest' ? 'newest first' : 'oldest first'}`}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 self-start rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer sm:self-auto"
          >
            {sortBy === 'newest' ? (
              <ArrowDownWideNarrow className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
            ) : (
              <ArrowUpNarrowWide className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
            )}
            <span>{sortBy === 'newest' ? 'Newest first' : 'Oldest first'}</span>
          </button>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((cert) => (
            <CertificationCard
              key={cert.id}
              item={cert}
              onInspect={setInspectItem}
            />
          ))}
        </div>
      </div>

      <CertificationModal item={inspectItem} onClose={() => setInspectItem(null)} />
    </section>
  );
}
