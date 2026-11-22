'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  ExternalLink,
  Globe,
  Save,
  Search,
  Share2,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  SectionHeader,
  Select,
  Switch,
  Tabs,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { SEO_PAGE_KEYS, SEO_PAGE_LABELS, type SeoPageKey } from '@/constants/system';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { calculateSeoScore } from '@/lib/system/helpers';
import type { PageSeoEntry, SeoOverviewDto, UpdateSeoConfigInput } from '@/types/system';
import { SeoManagerSkeleton } from './system-skeletons';

export function SeoManagerWorkspace() {
  const { toast } = useToast();
  const { data, error, isLoading, mutate } = useApi<SeoOverviewDto>(API_ROUTES.ADMIN_SEO);

  const [activeTab, setActiveTab] = useState('meta');
  const [selectedPage, setSelectedPage] = useState<'global' | SeoPageKey>('global');
  const [form, setForm] = useState<UpdateSeoConfigInput | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data && !form) {
      setForm(data.config);
    }
  }, [data, form]);

  if (isLoading && !data) return <SeoManagerSkeleton />;
  if (error || !data || !form) {
    return (
      <ErrorState
        title="Unable to load SEO Manager"
        description={error?.message ?? 'Retry loading SEO settings.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const liveScore = calculateSeoScore(form);
  const activePageEntry: PageSeoEntry | null =
    selectedPage === 'global'
      ? null
      : form.pages.find((p) => p.pageKey === selectedPage) ?? {
          pageKey: selectedPage,
          title: form.global.title,
          description: form.global.description,
          ogImage: form.global.ogImage,
          canonical: `${data.siteUrl}${SEO_PAGE_LABELS[selectedPage].path}`,
          twitterCard: form.global.twitterCard,
          robotsIndex: true,
          robotsFollow: true,
        };

  function updateGlobalField<K extends keyof UpdateSeoConfigInput['global']>(
    field: K,
    value: UpdateSeoConfigInput['global'][K],
  ) {
    setForm((prev) => (prev ? { ...prev, global: { ...prev.global, [field]: value } } : prev));
  }

  function updatePageField<K extends keyof PageSeoEntry>(
    pageKey: SeoPageKey,
    field: K,
    value: PageSeoEntry[K],
  ) {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.pages.some((p) => p.pageKey === pageKey);
      const nextPages = exists
        ? prev.pages.map((p) => (p.pageKey === pageKey ? { ...p, [field]: value } : p))
        : [
            ...prev.pages,
            {
              pageKey,
              title: prev.global.title,
              description: prev.global.description,
              ogImage: prev.global.ogImage,
              canonical: `${data?.siteUrl ?? ''}${SEO_PAGE_LABELS[pageKey].path}`,
              twitterCard: prev.global.twitterCard,
              robotsIndex: true,
              robotsFollow: true,
              [field]: value,
            },
          ];
      return { ...prev, pages: nextPages };
    });
  }

  async function handleSave() {
    if (!form) return;
    setSaving(true);
    try {
      const res = await http.put<SeoOverviewDto>(API_ROUTES.ADMIN_SEO, form);
      if (res.data) {
        setForm(res.data.config);
      }
      toast({
        variant: 'success',
        title: 'SEO configuration saved',
        description: 'Meta tags, JSON-LD Person schema, and robots rules updated.',
      });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to save SEO config',
        description: err instanceof Error ? err.message : 'Check input values.',
      });
    } finally {
      setSaving(false);
    }
  }

  const currentTitle = activePageEntry ? activePageEntry.title : form.global.title;
  const currentDescription = activePageEntry
    ? activePageEntry.description
    : form.global.description;
  const currentOgImage = activePageEntry ? activePageEntry.ogImage : form.global.ogImage;
  const currentTwitterCard = activePageEntry
    ? activePageEntry.twitterCard
    : form.global.twitterCard;
  const previewUrl = activePageEntry
    ? activePageEntry.canonical || `${data.siteUrl}${SEO_PAGE_LABELS[activePageEntry.pageKey].path}`
    : form.global.canonicalBase || data.siteUrl;

  const jsonLdPayload = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: form.jsonLd.name,
    jobTitle: form.jsonLd.jobTitle,
    url: form.jsonLd.url || data.siteUrl,
    ...(form.jsonLd.description ? { description: form.jsonLd.description } : {}),
    ...(form.jsonLd.image ? { image: form.jsonLd.image } : {}),
    ...(form.jsonLd.email ? { email: form.jsonLd.email } : {}),
    ...(form.jsonLd.worksFor
      ? { worksFor: { '@type': 'Organization', name: form.jsonLd.worksFor } }
      : {}),
    ...(form.jsonLd.addressLocality
      ? { address: { '@type': 'PostalAddress', addressLocality: form.jsonLd.addressLocality } }
      : {}),
    sameAs: form.jsonLd.sameAs,
    knowsAbout: form.jsonLd.knowsAbout,
  };

  const scoreTone =
    liveScore.score >= 85
      ? 'text-[var(--status-success)]'
      : liveScore.score >= 60
        ? 'text-[var(--status-warning)]'
        : 'text-[var(--status-danger)]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Search &amp; Social"
          title="SEO Manager"
          subtitle="Control global and per-page metadata, Schema.org Person JSON-LD, live Google &amp; social previews, and auto-generated sitemap &amp; robots rules."
        />
        <Button onClick={handleSave} isLoading={saving}>
          <Save className="h-4 w-4" /> Save SEO Settings
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">SEO Health Score</h3>
            <Badge
              variant={
                liveScore.score >= 85 ? 'success' : liveScore.score >= 60 ? 'warning' : 'danger'
              }
            >
              {liveScore.score} / 100
            </Badge>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-[var(--accent-solid)]/30 bg-[var(--bg-elevated)]">
              <span className={`text-2xl font-bold tabular-numerals ${scoreTone}`}>
                {liveScore.score}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Score recalculates live as you optimize title lengths, meta descriptions, social cards, and structured data.
            </p>
          </div>
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {liveScore.hints.map((hint) => (
              <div key={hint.id} className="flex items-start gap-2 text-xs">
                {hint.severity === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" />
                ) : hint.severity === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warning)]" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-danger)]" />
                )}
                <span className="text-[var(--text-secondary)]">{hint.message}</span>
              </div>
            ))}
          </div>
        </Card>

        <div className="xl:col-span-2 space-y-5">
          <Tabs
            layoutGroupId="seo-tabs"
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'meta', label: 'Meta & Previews', icon: <Search className="h-3.5 w-3.5" /> },
              { id: 'jsonld', label: 'JSON-LD Person', icon: <Code2 className="h-3.5 w-3.5" /> },
              {
                id: 'crawl',
                label: 'Sitemap & Robots',
                icon: <Globe className="h-3.5 w-3.5" />,
                badge: data.sitemapUrls.length,
              },
            ]}
          />

          {activeTab === 'meta' && (
            <div className="space-y-5">
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Metadata Scope
                  </h3>
                  <div className="w-60">
                    <Select
                      aria-label="Select page scope"
                      value={selectedPage}
                      onChange={(e) => setSelectedPage(e.target.value as 'global' | SeoPageKey)}
                      options={[
                        { label: 'Global Defaults', value: 'global' },
                        ...SEO_PAGE_KEYS.map((k) => ({
                          label: `${SEO_PAGE_LABELS[k].label} (${SEO_PAGE_LABELS[k].path})`,
                          value: k,
                        })),
                      ]}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="font-medium text-[var(--text-secondary)]">Meta Title</label>
                    <span className="tabular-numerals text-[var(--text-muted)]">
                      {currentTitle.length} / 60 chars
                    </span>
                  </div>
                  <Input
                    value={currentTitle}
                    onChange={(e) =>
                      selectedPage === 'global'
                        ? updateGlobalField('title', e.target.value)
                        : updatePageField(selectedPage, 'title', e.target.value)
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="font-medium text-[var(--text-secondary)]">
                      Meta Description
                    </label>
                    <span className="tabular-numerals text-[var(--text-muted)]">
                      {currentDescription.length} / 160 chars
                    </span>
                  </div>
                  <Textarea
                    rows={3}
                    value={currentDescription}
                    onChange={(e) =>
                      selectedPage === 'global'
                        ? updateGlobalField('description', e.target.value)
                        : updatePageField(selectedPage, 'description', e.target.value)
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      OG Image URL
                    </label>
                    <Input
                      value={currentOgImage}
                      onChange={(e) =>
                        selectedPage === 'global'
                          ? updateGlobalField('ogImage', e.target.value)
                          : updatePageField(selectedPage, 'ogImage', e.target.value)
                      }
                      placeholder="/opengraph-image or https://res.cloudinary.com/..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {selectedPage === 'global' ? 'Canonical Base URL' : 'Page Canonical URL'}
                    </label>
                    <Input
                      value={
                        activePageEntry ? activePageEntry.canonical : form.global.canonicalBase
                      }
                      onChange={(e) =>
                        selectedPage === 'global'
                          ? updateGlobalField('canonicalBase', e.target.value)
                          : updatePageField(selectedPage, 'canonical', e.target.value)
                      }
                      placeholder={data.siteUrl}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Twitter Card
                    </label>
                    <Select
                      value={currentTwitterCard}
                      onChange={(e) => {
                        const val = e.target.value as 'summary' | 'summary_large_image';
                        if (selectedPage === 'global') {
                          updateGlobalField('twitterCard', val);
                        } else {
                          updatePageField(selectedPage, 'twitterCard', val);
                        }
                      }}
                      options={[
                        { label: 'Summary Large Image', value: 'summary_large_image' },
                        { label: 'Summary', value: 'summary' },
                      ]}
                    />
                  </div>
                  {activePageEntry ? (
                    <div className="flex items-end gap-5 pb-2">
                      <Switch
                        checked={activePageEntry.robotsIndex}
                        onChange={(v) => updatePageField(activePageEntry.pageKey, 'robotsIndex', v)}
                        label="Index"
                      />
                      <Switch
                        checked={activePageEntry.robotsFollow}
                        onChange={(v) =>
                          updatePageField(activePageEntry.pageKey, 'robotsFollow', v)
                        }
                        label="Follow"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        Twitter / X Handle
                      </label>
                      <Input
                        value={form.global.twitterHandle}
                        onChange={(e) => updateGlobalField('twitterHandle', e.target.value)}
                        placeholder="@abhishekgarg"
                      />
                    </div>
                  )}
                </div>

                {selectedPage === 'global' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Global SEO Keywords (comma-separated)
                    </label>
                    <Input
                      value={form.global.keywords.join(', ')}
                      onChange={(e) =>
                        updateGlobalField(
                          'keywords',
                          e.target.value
                            .split(',')
                            .map((k) => k.trim())
                            .filter(Boolean),
                        )
                      }
                    />
                  </div>
                )}
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                    <Search className="h-3.5 w-3.5 text-[var(--accent-solid)]" /> Live Google Search
                    Snippet
                  </p>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-1">
                    <p className="text-xs text-[var(--text-muted)] truncate">{previewUrl}</p>
                    <p className="text-base font-medium text-[#38BDF8] line-clamp-1">
                      {currentTitle || 'Untitled Portfolio Page'}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                      {currentDescription ||
                        'Add a compelling meta description to preview how Google renders this page.'}
                    </p>
                  </div>
                </Card>

                <Card className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                    <Share2 className="h-3.5 w-3.5 text-[var(--accent-solid)]" /> OpenGraph / X
                    Social Card
                  </p>
                  <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                    {currentOgImage ? (
                      <div className="relative h-32 w-full overflow-hidden">
                        <Image
                          src={currentOgImage}
                          alt="Social card preview"
                          fill
                          sizes="(max-width: 1024px) 100vw, 480px"
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-28 items-center justify-center text-xs text-[var(--text-muted)]">
                        No OG image configured (1200×630 recommended)
                      </div>
                    )}
                    <div className="p-3 space-y-0.5">
                      <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] truncate">
                        {previewUrl.replace(/^https?:\/\//, '')}
                      </p>
                      <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
                        {currentTitle}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                        {currentDescription}
                      </p>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {activeTab === 'jsonld' && (
            <Card className="space-y-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Schema.org Person Structured Data
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Full Name
                  </label>
                  <Input
                    value={form.jsonLd.name}
                    onChange={(e) =>
                      setForm({ ...form, jsonLd: { ...form.jsonLd, name: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Job Title
                  </label>
                  <Input
                    value={form.jsonLd.jobTitle}
                    onChange={(e) =>
                      setForm({ ...form, jsonLd: { ...form.jsonLd, jobTitle: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Canonical Site URL
                  </label>
                  <Input
                    value={form.jsonLd.url}
                    onChange={(e) =>
                      setForm({ ...form, jsonLd: { ...form.jsonLd, url: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Profile Image URL
                  </label>
                  <Input
                    value={form.jsonLd.image}
                    onChange={(e) =>
                      setForm({ ...form, jsonLd: { ...form.jsonLd, image: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Works For
                  </label>
                  <Input
                    value={form.jsonLd.worksFor}
                    onChange={(e) =>
                      setForm({ ...form, jsonLd: { ...form.jsonLd, worksFor: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Location
                  </label>
                  <Input
                    value={form.jsonLd.addressLocality}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        jsonLd: { ...form.jsonLd, addressLocality: e.target.value },
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  sameAs Profile URLs (one per line)
                </label>
                <Textarea
                  rows={3}
                  value={form.jsonLd.sameAs.join('\n')}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      jsonLd: {
                        ...form.jsonLd,
                        sameAs: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  knowsAbout Skills (comma-separated)
                </label>
                <Input
                  value={form.jsonLd.knowsAbout.join(', ')}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      jsonLd: {
                        ...form.jsonLd,
                        knowsAbout: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Live JSON-LD Output Preview
                </label>
                <pre className="max-h-56 overflow-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
                  {JSON.stringify(jsonLdPayload, null, 2)}
                </pre>
              </div>
            </Card>
          )}

          {activeTab === 'crawl' && (
            <div className="space-y-4">
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    robots.txt Controls
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <a
                      href="/robots.txt"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-solid)] hover:underline"
                    >
                      /robots.txt <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="/sitemap.xml"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-solid)] hover:underline"
                    >
                      /sitemap.xml <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <Switch
                  checked={form.robots.allowIndexing}
                  onChange={(checked) =>
                    setForm({ ...form, robots: { ...form.robots, allowIndexing: checked } })
                  }
                  label="Allow search engines to index public portfolio pages"
                  description="/admin and /api/admin are always disallowed automatically."
                />

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Disallowed Paths (one per line)
                  </label>
                  <Textarea
                    rows={3}
                    value={form.robots.disallowPaths.join('\n')}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        robots: {
                          ...form.robots,
                          disallowPaths: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Custom Robots Directives
                  </label>
                  <Textarea
                    rows={2}
                    value={form.robots.customRules}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        robots: { ...form.robots, customRules: e.target.value },
                      })
                    }
                    placeholder="Crawl-delay: 2"
                  />
                </div>

                <pre className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-secondary)]">
                  {data.robotsPreview}
                </pre>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Auto-Generated Sitemap URLs ({data.sitemapUrls.length})
                  </h3>
                  <Badge variant="accent">Dynamic from published DB content</Badge>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)] text-xs">
                  {data.sitemapUrls.map((entry) => (
                    <div key={entry.url} className="flex items-center justify-between gap-2 py-2">
                      <span className="font-mono text-[var(--text-primary)] truncate">
                        {entry.url}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="neutral">{entry.source}</Badge>
                        <span className="tabular-numerals text-[var(--text-muted)]">
                          p={entry.priority.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
