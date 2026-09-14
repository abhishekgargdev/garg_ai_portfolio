import Markdown from 'react-markdown';
import { ArrowDown, ArrowUpRight, Layers } from 'lucide-react';
import { PORTFOLIO_SECTIONS, type PortfolioSectionKey } from '@/constants/sections';
import { formatShortDate, sanitizeUrl } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, EmptyState, SectionHeader } from '@/components/ui';
import { FadeIn, ScrollReveal, SlideUp, TextReveal, Typewriter } from '@/components/motion';
import type { SectionDocumentBase } from '@/types/section';
import type { PublicSettings } from '@/types/settings';

export function HomeHeroShell({
  settings,
  firstSectionKey,
}: {
  settings: PublicSettings;
  firstSectionKey?: PortfolioSectionKey;
}) {
  return (
    <section className="container-page py-20 md:py-28 lg:py-32">
      <div className="max-w-3xl space-y-6">
        <FadeIn>
          <p className="text-sm font-medium text-[var(--accent-solid)]">
            {settings.siteName} · {settings.seo.jobTitle}
          </p>
        </FadeIn>

        <h1
          className="font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontSize: 'var(--text-hero)', lineHeight: 1.08 }}
        >
          <TextReveal text="Building reliable full-stack platforms and applied AI systems." />
        </h1>

        <SlideUp delay={0.12}>
          <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
            {settings.tagline}
          </p>
        </SlideUp>

        <SlideUp delay={0.18}>
          <p className="text-sm text-[var(--text-muted)]">
            Core focus:{' '}
            <Typewriter
              phrases={[
                'MERN & Next.js App Router architecture.',
                'TypeScript & high-throughput Node.js backends.',
                'Production LLM integrations & multi-provider routing.',
              ]}
              className="font-medium text-[var(--text-primary)]"
            />
          </p>
        </SlideUp>

        {firstSectionKey && (
          <SlideUp delay={0.24}>
            <div className="pt-2">
              <a
                href={`#${firstSectionKey}`}
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-accent-gradient px-5 text-sm font-medium text-[var(--text-inverse)] shadow-[var(--shadow-sm)] hover:brightness-110 transition-all whitespace-nowrap"
              >
                <span>Explore {PORTFOLIO_SECTIONS[firstSectionKey].label}</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </SlideUp>
        )}
      </div>
    </section>
  );
}

export function HomeEmptyShell() {
  return (
    <section className="container-page pb-24">
      <EmptyState
        icon={<Layers className="h-5 w-5" />}
        title="Portfolio sections ready for published content"
        description="Sections configured as visible with published database entries render here automatically in the exact order defined in site settings."
      />
    </section>
  );
}

/**
 * Generic public section renderer for the Home page shell.
 * As dedicated section components are added, each key can route to its specialized view here.
 */
export function HomeSectionShell({
  sectionKey,
  items,
}: {
  sectionKey: PortfolioSectionKey;
  items: SectionDocumentBase[];
}) {
  const meta = PORTFOLIO_SECTIONS[sectionKey];

  return (
    <section
      id={meta.id}
      aria-labelledby={`heading-${meta.id}`}
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <div id={`heading-${meta.id}`}>
            <SectionHeader
              eyebrow={meta.eyebrow}
              title={meta.label}
              subtitle={meta.description}
            />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.06}>
          <div className="grid gap-6 md:grid-cols-2">
            {items.map((item) => {
              const title = String(item.title ?? item.name ?? item.role ?? meta.label);
              const subtitle = String(item.subtitle ?? item.company ?? item.issuer ?? '');
              const summary = String(item.summary ?? item.description ?? item.bio ?? '');
              const tags = Array.isArray(item.tags)
                ? (item.tags as string[])
                : Array.isArray(item.skills)
                  ? (item.skills as string[])
                  : [];
              const safeExternalUrl = sanitizeUrl(
                typeof item.externalUrl === 'string'
                  ? item.externalUrl
                  : typeof item.url === 'string'
                    ? item.url
                    : undefined,
              );

              return (
                <Card key={item._id} variant="glass" interactive className="flex flex-col justify-between">
                  <div>
                    <CardHeader>
                      <div className="space-y-1">
                        {subtitle && (
                          <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
                        )}
                        <CardTitle>{title}</CardTitle>
                      </div>
                      {safeExternalUrl && (
                        <a
                          href={safeExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${title}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)] transition-colors"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      )}
                    </CardHeader>

                    {summary && (
                      <CardContent>
                        <div className="prose prose-sm dark:prose-invert max-w-none text-[var(--text-secondary)]">
                          <Markdown>{summary}</Markdown>
                        </div>
                      </CardContent>
                    )}
                  </div>

                  {(tags.length > 0 || item.updatedAt) && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                      <span>{tags.join(' · ')}</span>
                      <span className="tabular-numerals">{formatShortDate(item.updatedAt)}</span>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
