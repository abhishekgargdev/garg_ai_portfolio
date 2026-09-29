'use client';

import { useCallback, useState } from 'react';
import { Check, Link2, Linkedin, Share2 } from 'lucide-react';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { useToast } from '@/components/ui/toast';

export interface ArticleShareBarProps {
  title: string;
  articleUrl: string;
  linkedinUrl?: string | null;
}

/**
 * Share toolbar with Copy Link, LinkedIn share, X share, and optional "Discuss on LinkedIn" CTA.
 */
export function ArticleShareBar({
  title,
  articleUrl,
  linkedinUrl,
}: ArticleShareBarProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const safeLinkedIn = linkedinUrl && isSafeHttpUrl(linkedinUrl) ? linkedinUrl : null;
  const encodedUrl = encodeURIComponent(articleUrl);
  const encodedTitle = encodeURIComponent(title);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(articleUrl);
      setCopied(true);
      toast({ variant: 'success', title: 'Article link copied' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ variant: 'error', title: 'Could not copy link' });
    }
  }, [articleUrl, toast]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] mr-1">
          <Share2 className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
          Share
        </span>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--status-success)]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Copy link
            </>
          )}
        </button>

        <a
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
        >
          <Linkedin className="h-3.5 w-3.5 text-[var(--accent-to)]" aria-hidden="true" />
          LinkedIn
        </a>

        <a
          href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
        >
          X / Twitter
        </a>
      </div>

      {safeLinkedIn && (
        <a
          href={safeLinkedIn}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-[var(--radius-md)] bg-accent-gradient px-4 text-xs font-semibold text-[var(--text-inverse)] shadow-[var(--shadow-sm)] transition-opacity hover:opacity-95"
        >
          <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
          Discuss on LinkedIn
        </a>
      )}
    </div>
  );
}
