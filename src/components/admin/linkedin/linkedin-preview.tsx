'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  MessageSquare,
  Monitor,
  Repeat2,
  Send,
  Smartphone,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import {
  LINKEDIN_MAX_POST_CHARS,
  LINKEDIN_MAX_HASHTAGS,
  LINKEDIN_PREVIEW_TRUNCATE_CHARS,
} from '@/constants/linkedin';
import { cn } from '@/lib/utils';

export interface PreviewChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  blocking?: boolean;
  detail?: string;
}

export interface LinkedinPreviewProps {
  authorName?: string;
  authorHeadline?: string;
  body: string;
  hashtags: string[];
  mediaUrl?: string;
  mediaAlt?: string;
  linkUrl?: string;
  linkTitle?: string;
  linkDescription?: string;
  checklist?: PreviewChecklistItem[];
}

export function LinkedinPreview({
  authorName = 'Abhishek Garg',
  authorHeadline = 'Senior AI & Full Stack Engineer · Bajaj Finserv',
  body,
  hashtags,
  mediaUrl,
  mediaAlt,
  linkUrl,
  linkTitle,
  linkDescription,
  checklist,
}: LinkedinPreviewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [expanded, setExpanded] = useState(false);

  const cleanTags = hashtags
    .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`))
    .filter(Boolean);
  const tagsLine = cleanTags.join(' ');
  const fullText =
    tagsLine && !body.includes(tagsLine) ? `${body.trim()}\n\n${tagsLine}` : body.trim();
  const charCount = fullText.length;
  const overLimit = charCount > LINKEDIN_MAX_POST_CHARS;
  const shouldTruncate = !expanded && charCount > LINKEDIN_PREVIEW_TRUNCATE_CHARS;
  const visibleText = shouldTruncate
    ? fullText.slice(0, LINKEDIN_PREVIEW_TRUNCATE_CHARS).trimEnd()
    : fullText;

  let linkHost = '';
  if (linkUrl) {
    try {
      linkHost = new URL(linkUrl).hostname.replace(/^www\./, '');
    } catch {
      linkHost = linkUrl;
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Live LinkedIn Preview
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              <span className={cn(overLimit ? 'font-semibold text-rose-400' : '')}>
                {charCount} / {LINKEDIN_MAX_POST_CHARS} chars
              </span>{' '}
              · {cleanTags.length}/{LINKEDIN_MAX_HASHTAGS} hashtags · fold at{' '}
              {LINKEDIN_PREVIEW_TRUNCATE_CHARS}c
            </p>
          </div>
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              aria-pressed={viewport === 'desktop'}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium cursor-pointer',
                viewport === 'desktop'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              aria-pressed={viewport === 'mobile'}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium cursor-pointer',
                viewport === 'mobile'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div
          className={cn(
            'mx-auto overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] transition-all',
            viewport === 'mobile' ? 'max-w-[360px]' : 'w-full',
          )}
        >
          <div className="flex items-start gap-3 p-4 pb-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full accent-gradient-bg text-sm font-bold text-[#050a14]">
              AG
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {authorName}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">{authorHeadline}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <span>Just now</span>
                <span>·</span>
                <Globe className="h-3 w-3" />
              </p>
            </div>
          </div>

          <div className="px-4 py-2 text-sm leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words">
            {visibleText || (
              <span className="italic text-[var(--text-muted)]">
                Your generated or drafted post will preview here with LinkedIn line breaks…
              </span>
            )}
            {shouldTruncate && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="ml-1 font-medium text-[var(--accent-teal)] hover:underline cursor-pointer"
              >
                …see more
              </button>
            )}
            {expanded && fullText.length > LINKEDIN_PREVIEW_TRUNCATE_CHARS && (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="mt-2 block text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Collapse fold preview
              </button>
            )}
          </div>

          {mediaUrl && (
            <div className="relative mt-2 h-64 w-full border-y border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden">
              <Image
                src={mediaUrl}
                alt={mediaAlt || 'LinkedIn post attachment'}
                fill
                sizes="(max-width: 768px) 100vw, 560px"
                referrerPolicy="no-referrer"
                className="object-cover"
              />
            </div>
          )}

          {!mediaUrl && linkUrl && (
            <div className="mx-4 my-2 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                {linkHost}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {linkTitle || linkUrl}
              </p>
              {linkDescription && (
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {linkDescription}
                </p>
              )}
            </div>
          )}

          <div className="mt-2 grid grid-cols-4 border-t border-[var(--border-subtle)] px-2 py-1.5 text-xs text-[var(--text-muted)]">
            <span className="flex items-center justify-center gap-1.5 py-1.5">
              <ThumbsUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Like</span>
            </span>
            <span className="flex items-center justify-center gap-1.5 py-1.5">
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Comment</span>
            </span>
            <span className="flex items-center justify-center gap-1.5 py-1.5">
              <Repeat2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Repost</span>
            </span>
            <span className="flex items-center justify-center gap-1.5 py-1.5">
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Send</span>
            </span>
          </div>
        </div>
      </div>

      {/* Live Pre-flight Safety Checklist */}
      {checklist && checklist.length > 0 && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Pre-Flight Safety Checklist
          </h4>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li key={item.id} className="flex items-start gap-2 text-xs">
                {item.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : item.blocking ? (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'font-medium',
                      item.passed
                        ? 'text-[var(--text-primary)]'
                        : item.blocking
                          ? 'text-rose-300'
                          : 'text-amber-300',
                    )}
                  >
                    {item.label}
                  </span>
                  {item.detail && (
                    <p className="text-[11px] text-[var(--text-muted)]">{item.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
