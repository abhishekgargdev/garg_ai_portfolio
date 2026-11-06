'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  Info,
  Sparkles,
  Square,
  UserCheck,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { Button, ErrorState, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { ProfileSyncBlock, ProfileSyncData } from '@/types/linkedin';
import { ProfileSyncSkeleton } from './linkedin-skeleton';

const SECTION_LABELS: Record<ProfileSyncBlock['section'], string> = {
  headline: 'Headlines (3 Options)',
  about: 'About',
  experience: 'Experience',
  skills: 'Top 50 Skills',
  featured: 'Featured',
  projects: 'Projects',
  certifications: 'Certifications',
};

export function ProfileSyncWorkspace() {
  const toast = useToast();
  const syncApi = useApi<ProfileSyncData>(API_ROUTES.ADMIN_LINKEDIN_PROFILE_SYNC);
  const [sectionFilter, setSectionFilter] = useState<'all' | ProfileSyncBlock['section']>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [enhancing, setEnhancing] = useState(false);

  const data = syncApi.data;
  const completedIds = data?.completedIds ?? [];
  const blocks = data?.blocks ?? [];

  const handleCopy = async (block: ProfileSyncBlock) => {
    try {
      await navigator.clipboard.writeText(block.linkedinText);
      setCopiedId(block.id);
      toast.success(`Copied "${block.label}" to clipboard`);
      window.setTimeout(() => setCopiedId((prev) => (prev === block.id ? null : prev)), 1800);
    } catch {
      toast.error('Clipboard write blocked by browser.');
    }
  };

  const handleToggleDone = async (blockId: string) => {
    if (!data) return;
    const isDone = completedIds.includes(blockId);
    const nextIds = isDone
      ? completedIds.filter((id) => id !== blockId)
      : [...completedIds, blockId];

    const previous = data;
    await syncApi.mutate({ ...data, completedIds: nextIds }, false);
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_PROFILE_SYNC, { completedIds: nextIds });
    } catch (err) {
      await syncApi.mutate(previous, false);
      toast.error(err instanceof Error ? err.message : 'Failed to save checklist state');
    }
  };

  const handleEnhanceWithAi = async () => {
    setEnhancing(true);
    try {
      const res = await http.post<ProfileSyncData>(API_ROUTES.ADMIN_LINKEDIN_PROFILE_SYNC);
      await syncApi.mutate(res.data, false);
      toast.success('Refined Headline, About, and Featured LinkedIn copy with Gemini');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI refinement failed');
    } finally {
      setEnhancing(false);
    }
  };

  if (syncApi.isLoading) {
    return <ProfileSyncSkeleton />;
  }

  if (syncApi.error || !data) {
    return (
      <ErrorState
        title="Unable to load LinkedIn Profile Sync"
        message={syncApi.error?.message || 'Unexpected error loading profile data.'}
        onRetry={() => {
          void syncApi.mutate();
        }}
      />
    );
  }

  const visibleBlocks =
    sectionFilter === 'all'
      ? blocks
      : blocks.filter((block) => block.section === sectionFilter);

  const doneCount = blocks.filter((b) => completedIds.includes(b.id)).length;
  const pct = blocks.length > 0 ? Math.round((doneCount / blocks.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Link
                href={ADMIN_ROUTES.LINKEDIN}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent-teal)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>LinkedIn Studio</span>
              </Link>
            </div>
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-5 w-5 text-[var(--accent-teal)]" />
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                LinkedIn Profile Sync (Copy-Assist)
              </h1>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Side-by-side Portfolio vs LinkedIn copy with one-click copy and checklist tracking (
              {doneCount} / {blocks.length} completed · {pct}%).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              isLoading={enhancing}
              onClick={handleEnhanceWithAi}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Refine Headlines & About with AI
            </Button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-accent)]/40 bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
          <p>{data.notice}</p>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full accent-gradient-bg transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Profile Sync sections">
        <button
          type="button"
          onClick={() => setSectionFilter('all')}
          className={cn(
            'min-h-10 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium cursor-pointer',
            sectionFilter === 'all'
              ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
          )}
        >
          All ({blocks.length})
        </button>
        {(Object.keys(SECTION_LABELS) as Array<ProfileSyncBlock['section']>).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSectionFilter(key)}
            className={cn(
              'min-h-10 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium cursor-pointer',
              sectionFilter === key
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
            )}
          >
            {SECTION_LABELS[key]}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {visibleBlocks.map((block) => {
          const isDone = completedIds.includes(block.id);
          const isCopied = copiedId === block.id;
          return (
            <section
              key={block.id}
              className={cn(
                'rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] p-4 sm:p-5 transition-colors',
                isDone ? 'border-emerald-500/40' : 'border-[var(--border-subtle)]',
              )}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleDone(block.id)}
                    aria-pressed={isDone}
                    aria-label={`Mark ${block.label} as synced`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--accent-teal)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    {isDone ? (
                      <CheckSquare className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Square className="h-5 w-5 text-[var(--text-muted)]" />
                    )}
                  </button>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {block.label}
                    </h2>
                    {block.charLimit && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {block.linkedinText.length} / {block.charLimit} chars
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant={isCopied ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => handleCopy(block)}
                    leftIcon={
                      isCopied ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )
                    }
                  >
                    {isCopied ? 'Copied' : 'Copy LinkedIn Text'}
                  </Button>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Portfolio Source
                  </p>
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
                    {block.portfolioText}
                  </pre>
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)]/30 bg-[var(--bg-elevated)] p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-teal)]">
                    LinkedIn Copy (Paste-Ready)
                  </p>
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-[var(--text-primary)]">
                    {block.linkedinText}
                  </pre>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
