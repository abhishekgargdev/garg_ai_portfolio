'use client';

import { useCallback, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Github,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react';
import { DEFAULT_CONTACT_INFO } from '@/constants/contact';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { useToast } from '@/components/ui/toast';
import type { SocialLink } from '@/types/settings';

export interface ContactInfoPanelProps {
  socials?: SocialLink[];
  location?: string;
  availabilityText?: string;
}

function resolveSocialUrl(socials: SocialLink[] | undefined, platform: string, fallback: string): string {
  const match = socials?.find((item) => item.platform === platform && item.visible);
  return match?.url || fallback;
}

/**
 * Left column of the shared Contact section: Email (with one-click copy-to-clipboard),
 * Location, LinkedIn, GitHub, and live Availability card.
 */
export function ContactInfoPanel({
  socials,
  location = DEFAULT_CONTACT_INFO.location,
  availabilityText = DEFAULT_CONTACT_INFO.availability,
}: ContactInfoPanelProps) {
  const { toast } = useToast();
  const [copiedEmail, setCopiedEmail] = useState(false);

  const rawEmail = resolveSocialUrl(socials, 'email', DEFAULT_CONTACT_INFO.email).replace(/^mailto:/i, '');
  const email = rawEmail.includes('@') ? rawEmail : DEFAULT_CONTACT_INFO.email;
  const linkedinUrl = resolveSocialUrl(socials, 'linkedin', DEFAULT_CONTACT_INFO.linkedinUrl);
  const githubUrl = resolveSocialUrl(socials, 'github', DEFAULT_CONTACT_INFO.githubUrl);

  const safeLinkedIn = isSafeHttpUrl(linkedinUrl) ? linkedinUrl : null;
  const safeGitHub = isSafeHttpUrl(githubUrl) ? githubUrl : null;

  const handleCopyEmail = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      toast({
        variant: 'success',
        title: 'Email copied',
        description: `${email} copied to clipboard.`,
      });
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      toast({
        variant: 'error',
        title: 'Could not copy email',
        description: 'Please select and copy the address manually.',
      });
    }
  }, [email, toast]);

  return (
    <div className="space-y-4">
      {/* Availability Card */}
      <div className="surface-glass rounded-[var(--radius-xl)] border-[var(--border-accent)] p-5 shadow-[var(--shadow-glow)]">
        <div className="flex items-start gap-3.5">
          <span className="relative mt-1 flex h-3 w-3 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--status-success)] opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[var(--status-success)]" />
          </span>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-solid)]">
              Availability
            </p>
            <p className="text-sm font-medium leading-relaxed text-[var(--text-primary)]">
              {availabilityText}
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-to)]" aria-hidden="true" />
              {DEFAULT_CONTACT_INFO.responseTime}
            </p>
          </div>
        </div>
      </div>

      {/* Email Card with Copy to Clipboard */}
      <div className="surface-glass rounded-[var(--radius-xl)] p-5 transition-colors hover:border-[var(--border-accent)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--text-muted)]">Direct Email</p>
              <a
                href={`mailto:${email}`}
                className="block truncate text-sm font-semibold text-[var(--text-primary)] transition-colors hover:text-[var(--accent-solid)]"
              >
                {email}
              </a>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyEmail}
            aria-label={`Copy ${email} to clipboard`}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
          >
            {copiedEmail ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--status-success)]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      {/* Location Card */}
      <div className="surface-glass rounded-[var(--radius-xl)] p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[var(--accent-to)]">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Location &amp; Timezone</p>
            <p className="text-sm font-semibold text-[var(--text-primary)]">{location}</p>
          </div>
        </div>
      </div>

      {/* Social Links Grid (LinkedIn & GitHub) */}
      <div className="grid gap-4 sm:grid-cols-2">
        {safeLinkedIn ? (
          <a
            href={safeLinkedIn}
            target="_blank"
            rel="noopener noreferrer"
            className="group surface-glass flex items-center justify-between gap-3 rounded-[var(--radius-xl)] p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--border-accent)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[var(--accent-to)]">
                <Linkedin className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Connect</p>
                <p className="text-sm font-semibold text-[var(--text-primary)]">LinkedIn</p>
              </div>
            </div>
            <ArrowUpRight
              className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-solid)]"
              aria-hidden="true"
            />
          </a>
        ) : (
          <div className="surface-glass flex items-center gap-3 rounded-[var(--radius-xl)] p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[var(--accent-to)]">
              <Linkedin className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[var(--text-muted)]">LinkedIn</p>
              <p className="truncate text-xs font-medium text-[var(--text-secondary)]">
                Configure in Admin Settings
              </p>
            </div>
          </div>
        )}

        {safeGitHub ? (
          <a
            href={safeGitHub}
            target="_blank"
            rel="noopener noreferrer"
            className="group surface-glass flex items-center justify-between gap-3 rounded-[var(--radius-xl)] p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--border-accent)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                <Github className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Open Source</p>
                <p className="text-sm font-semibold text-[var(--text-primary)]">GitHub</p>
              </div>
            </div>
            <ArrowUpRight
              className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-solid)]"
              aria-hidden="true"
            />
          </a>
        ) : (
          <div className="surface-glass flex items-center gap-3 rounded-[var(--radius-xl)] p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
              <Github className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[var(--text-muted)]">GitHub</p>
              <p className="truncate text-xs font-medium text-[var(--text-secondary)]">
                Configure in Admin Settings
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
