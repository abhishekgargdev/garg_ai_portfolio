'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  PenTool,
  X,
} from 'lucide-react';
import { NEWS_CATEGORY_DEFINITIONS } from '@/constants/news';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { NewsIdeaRecord } from '@/types/news';

export interface NewsCardProps {
  item: NewsIdeaRecord;
  isBusy?: boolean;
  onCreatePost: (item: NewsIdeaRecord) => void;
  onToggleSave: (item: NewsIdeaRecord) => void;
  onDismiss: (item: NewsIdeaRecord) => void;
  onVerifyManual: (item: NewsIdeaRecord) => void;
  onRequestBlockDomain: (item: NewsIdeaRecord) => void;
}

function formatRelativeAge(isoDate: string | null): string {
  if (!isoDate) return 'Recent';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'Recent';
  const diffMs = Date.now() - ts;
  if (diffMs < 0) {
    const daysAhead = Math.ceil(Math.abs(diffMs) / 86_400_000);
    return daysAhead === 0 ? 'Today' : `In ${daysAhead}d`;
  }
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export function NewsCard({
  item,
  isBusy = false,
  onCreatePost,
  onToggleSave,
  onDismiss,
  onVerifyManual,
  onRequestBlockDomain,
}: NewsCardProps) {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const categoryDef = NEWS_CATEGORY_DEFINITIONS[item.category];
  const isBuiltinCalendar = item.domain === 'calendar.builtin' || item.sourceType === 'celebration';
  const faviconUrl =
    !isBuiltinCalendar && item.domain && !faviconFailed
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.domain)}&sz=32`
      : null;

  return (
    <article
      className={cn(
        'flex flex-col justify-between gap-3.5 rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] p-4 transition-colors',
        item.verified
          ? 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
          : 'border-amber-500/40 bg-amber-500/[0.03]',
      )}
    >
      <div className="space-y-3">
        {/* Top metadata row: Source + favicon + Verification + Relative age */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              {faviconUrl ? (
                <Image
                  src={faviconUrl}
                  alt={item.domain}
                  width={16}
                  height={16}
                  referrerPolicy="no-referrer"
                  onError={() => setFaviconFailed(true)}
                  className="h-4 w-4 object-contain"
                />
              ) : isBuiltinCalendar ? (
                <Calendar className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
              ) : (
                <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              )}
            </span>
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {item.sourceName}
            </span>
            {item.domain && !isBuiltinCalendar && (
              <span className="truncate text-[11px] text-[var(--text-muted)]">
                ({item.domain})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {item.verified ? (
              <Badge variant="success" className="gap-1">
                <BadgeCheck className="h-3 w-3" />
                Verified
              </Badge>
            ) : (
              <Badge variant="warning" className="gap-1" title="Page title could not be verified automatically. Blocked from auto-scheduler until manually reviewed.">
                <AlertTriangle className="h-3 w-3" />
                Unverified
              </Badge>
            )}
            <Badge variant="neutral">{categoryDef?.shortLabel ?? item.category}</Badge>
            <span className="text-[11px] text-[var(--text-muted)]">
              {formatRelativeAge(item.publishedAt ?? item.fetchedAt)}
            </span>
          </div>
        </div>

        {/* Headline & Summary */}
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold leading-snug text-[var(--text-primary)]">
            {item.title}
          </h3>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {item.summary}
          </p>
        </div>

        {/* Why it matters + Post angle */}
        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
          <div>
            <span className="font-semibold text-[var(--accent-teal)]">Why it matters: </span>
            <span className="text-[var(--text-secondary)]">{item.whyItMatters}</span>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <span className="font-semibold text-[var(--accent-sky)]">Post angle: </span>
            <span className="text-[var(--text-secondary)]">{item.postAngle}</span>
          </div>
        </div>

        {/* Unverified auto-scheduler notice */}
        {!item.verified && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
            <span>
              Unverified source — blocked from auto-scheduler until you verify the link.
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onVerifyManual(item)}
              className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Verified
            </button>
          </div>
        )}
      </div>

      {/* Footer: Score / Provider + Actions */}
      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            Score <strong className="text-[var(--text-primary)]">{item.score}</strong>/100 ·{' '}
            {item.provider}
          </span>
          {item.used && <Badge variant="accent">Used in post</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={() => onCreatePost(item)}
            leftIcon={<PenTool className="h-3.5 w-3.5" />}
          >
            Create post
          </Button>

          <a
            href={item.finalUrl || item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
          >
            <span>Open source</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <Button
            variant={item.saved ? 'secondary' : 'ghost'}
            size="sm"
            disabled={isBusy}
            onClick={() => onToggleSave(item)}
            leftIcon={
              item.saved ? (
                <BookmarkCheck className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )
            }
          >
            {item.saved ? 'Saved' : 'Save'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => onDismiss(item)}
            leftIcon={<X className="h-3.5 w-3.5" />}
          >
            Dismiss
          </Button>

          {!isBuiltinCalendar && item.domain && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => onRequestBlockDomain(item)}
              leftIcon={<Ban className="h-3.5 w-3.5 text-rose-400" />}
              className="text-rose-400 hover:text-rose-300"
            >
              Block domain
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
