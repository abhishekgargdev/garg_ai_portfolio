'use client';

import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import {
  NEWS_CATEGORIES,
  NEWS_CATEGORY_DEFINITIONS,
  NEWS_MODES,
  type NewsCategory,
  type NewsMode,
} from '@/constants/news';
import {
  Button,
  Drawer,
  FormField,
  Input,
  Select,
  Switch,
  TagInput,
} from '@/components/ui';
import type { ExtraRssFeed, NewsEngineSettings } from '@/types/news';

export interface NewsSettingsDrawerProps {
  open: boolean;
  settings: NewsEngineSettings;
  isSaving: boolean;
  onClose: () => void;
  onSave: (next: NewsEngineSettings) => Promise<void>;
}

export function NewsSettingsDrawer({
  open,
  settings,
  isSaving,
  onClose,
  onSave,
}: NewsSettingsDrawerProps) {
  const [draft, setDraft] = useState<NewsEngineSettings>(settings);
  const [feedLabel, setFeedLabel] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [feedCategory, setFeedCategory] = useState<NewsCategory>('tech-ai');

  useEffect(() => {
    if (open) {
      setDraft(settings);
    }
  }, [open, settings]);

  const toggleCategory = (category: NewsCategory) => {
    setDraft((prev) => {
      const exists = prev.enabledCategories.includes(category);
      if (exists && prev.enabledCategories.length <= 1) {
        return prev;
      }
      const next = exists
        ? prev.enabledCategories.filter((c) => c !== category)
        : [...prev.enabledCategories, category];
      return { ...prev, enabledCategories: next };
    });
  };

  const handleAddFeed = () => {
    const cleanLabel = feedLabel.trim();
    const cleanUrl = feedUrl.trim();
    if (!cleanLabel || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://'))) {
      return;
    }
    const nextFeed: ExtraRssFeed = {
      label: cleanLabel,
      url: cleanUrl,
      category: feedCategory,
    };
    setDraft((prev) => ({
      ...prev,
      extraRssFeeds: [...prev.extraRssFeeds, nextFeed],
    }));
    setFeedLabel('');
    setFeedUrl('');
  };

  const handleRemoveFeed = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      extraRssFeeds: prev.extraRssFeeds.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async () => {
    await onSave(draft);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="AI News Engine Settings"
      description="Control grounded search quota, categories, freshness windows, RSS sources, and domain blocklist."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSaving}
            onClick={handleSubmit}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Settings
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Provider Mode & Daily Quota */}
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Search Mode & Quota
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Engine Mode" htmlFor="news-mode-select">
              <Select
                id="news-mode-select"
                value={draft.newsMode}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, newsMode: e.target.value as NewsMode }))
                }
              >
                {NEWS_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ai-grounded'
                      ? 'AI Grounded + RSS Fallback (Recommended)'
                      : 'RSS-Only (Zero Grounded Calls)'}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Daily Grounded Search Budget (IST)"
              htmlFor="news-daily-budget"
              hint="Automatically switches to free RSS once exhausted."
            >
              <Input
                id="news-daily-budget"
                type="number"
                min={0}
                max={50}
                value={draft.dailyGroundedBudget}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    dailyGroundedBudget: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                  }))
                }
              />
            </FormField>
          </div>

          <Switch
            id="news-grok-search"
            checked={draft.useGrokSearch}
            onChange={(checked) => setDraft((prev) => ({ ...prev, useGrokSearch: checked }))}
            label="Enable Layer 3 Grok Live Search (optional)"
            description="Only used when Layer 1 & Layer 2 return fewer items than requested. Skips silently on errors."
          />
        </section>

        {/* Categories */}
        <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Categories
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {NEWS_CATEGORIES.map((cat) => {
              const def = NEWS_CATEGORY_DEFINITIONS[cat];
              const checked = draft.enabledCategories.includes(cat);
              return (
                <label
                  key={cat}
                  className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-teal)]"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[var(--text-primary)]">
                      {def.shortLabel}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {def.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* Freshness & Per-category limits */}
        <section className="grid gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-3">
          <FormField label="Max Age (General Days)" htmlFor="news-max-age">
            <Input
              id="news-max-age"
              type="number"
              min={1}
              max={14}
              value={draft.maxAgeDays}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  maxAgeDays: Math.max(1, Math.min(14, Number(e.target.value) || 2)),
                }))
              }
            />
          </FormField>

          <FormField label="Max Age (Companies Days)" htmlFor="news-company-age">
            <Input
              id="news-company-age"
              type="number"
              min={1}
              max={30}
              value={draft.companyMaxAgeDays}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  companyMaxAgeDays: Math.max(1, Math.min(30, Number(e.target.value) || 7)),
                }))
              }
            />
          </FormField>

          <FormField label="Items / Category" htmlFor="news-items-cat">
            <Input
              id="news-items-cat"
              type="number"
              min={1}
              max={12}
              value={draft.itemsPerCategory}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  itemsPerCategory: Math.max(1, Math.min(12, Number(e.target.value) || 5)),
                }))
              }
            />
          </FormField>
        </section>

        {/* Keywords, Regions & Blocked Domains */}
        <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
          <FormField label="Focus Keywords & Topics" hint="Boosts relevance scoring and search queries.">
            <TagInput
              value={draft.keywords}
              onChange={(keywords) => setDraft((prev) => ({ ...prev, keywords }))}
              maxTags={40}
              placeholder="Add keyword (e.g., LangGraph, Next.js 15, UPI)..."
            />
          </FormField>

          <FormField label="Regions" hint="Used in grounded queries (e.g., India, Global, US).">
            <TagInput
              value={draft.regions}
              onChange={(regions) => setDraft((prev) => ({ ...prev, regions }))}
              maxTags={10}
              placeholder="Add region..."
            />
          </FormField>

          <FormField label="Blocked Domains" hint="Stories from these domains are permanently ignored.">
            <TagInput
              value={draft.blockedDomains}
              onChange={(blockedDomains) =>
                setDraft((prev) => ({
                  ...prev,
                  blockedDomains: blockedDomains.map((d) => d.toLowerCase().replace(/^www\./, '')),
                }))
              }
              maxTags={100}
              placeholder="e.g., spam-site.com"
            />
          </FormField>
        </section>

        {/* Extra RSS Feeds */}
        <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Extra RSS / Atom Feeds ({draft.extraRssFeeds.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <Input
                value={feedLabel}
                onChange={(e) => setFeedLabel(e.target.value)}
                placeholder="Feed label (e.g., OpenAI Blog)"
              />
            </div>
            <div className="sm:col-span-5">
              <Input
                value={feedUrl}
                onChange={(e) => setFeedUrl(e.target.value)}
                placeholder="https://example.com/rss.xml"
              />
            </div>
            <div className="sm:col-span-3 flex gap-1.5">
              <Select
                value={feedCategory}
                onChange={(e) => setFeedCategory(e.target.value as NewsCategory)}
              >
                {NEWS_CATEGORIES.filter((c) => c !== 'celebration').map((c) => (
                  <option key={c} value={c}>
                    {NEWS_CATEGORY_DEFINITIONS[c].shortLabel}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleAddFeed}
                aria-label="Add RSS feed"
                leftIcon={<Plus className="h-4 w-4" />}
              />
            </div>
          </div>

          {draft.extraRssFeeds.length > 0 && (
            <ul className="space-y-2">
              {draft.extraRssFeeds.map((feed, idx) => (
                <li
                  key={`${feed.url}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {feed.label}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        · {NEWS_CATEGORY_DEFINITIONS[feed.category]?.shortLabel}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{feed.url}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFeed(idx)}
                    aria-label={`Remove ${feed.label}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Drawer>
  );
}
