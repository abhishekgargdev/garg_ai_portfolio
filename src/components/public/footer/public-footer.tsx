'use client';

import Link from 'next/link';
import { Download, Github, Globe, Linkedin, Mail, Twitter, Youtube } from 'lucide-react';
import { usePwa } from '@/components/pwa';
import { PORTFOLIO_SECTIONS } from '@/constants/sections';
import { sanitizeUrl } from '@/lib/utils';
import type { PublicSettings, SocialPlatform } from '@/types/settings';

interface PublicFooterProps {
  settings: PublicSettings;
}

function renderSocialIcon(platform: SocialPlatform) {
  switch (platform) {
    case 'github':
      return <Github className="h-4 w-4" aria-hidden="true" />;
    case 'linkedin':
      return <Linkedin className="h-4 w-4" aria-hidden="true" />;
    case 'email':
      return <Mail className="h-4 w-4" aria-hidden="true" />;
    case 'x':
      return <Twitter className="h-4 w-4" aria-hidden="true" />;
    case 'youtube':
      return <Youtube className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Globe className="h-4 w-4" aria-hidden="true" />;
  }
}

/**
 * Public site footer sourced from database settings.
 * Intentionally omits any Admin link — /admin is accessed by direct URL only.
 */
export function PublicFooter({ settings }: PublicFooterProps) {
  const currentYear = new Date().getFullYear();
  const pwa = usePwa();

  const activeSet = new Set(settings.activeSections);
  const quickLinks = settings.sectionOrder
    .filter((key) => settings.sectionVisibility[key] && activeSet.has(key))
    .slice(0, 8)
    .map((key) => ({
      key,
      label: PORTFOLIO_SECTIONS[key].label,
      href: `/#${PORTFOLIO_SECTIONS[key].id}`,
    }));

  const safeSocials = settings.socials
    .filter((social) => social.visible && !social.url.startsWith('TODO-VERIFY'))
    .map((social) => ({
      ...social,
      safeUrl: sanitizeUrl(social.url),
    }))
    .filter((social): social is typeof social & { safeUrl: string } => Boolean(social.safeUrl));

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 backdrop-blur-md">
      <div className="container-page py-12">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <Link
              href="/"
              className="inline-block text-lg font-bold tracking-tight text-[var(--text-primary)] hover:text-[var(--accent-solid)] transition-colors"
            >
              {settings.siteName}
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              {settings.tagline}
            </p>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Quick Links
            </h2>
            {quickLinks.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Navigation links appear automatically as sections are published.
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {quickLinks.map((link) => (
                  <li key={link.key}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-[32px] items-center text-[var(--text-secondary)] hover:text-[var(--accent-solid)] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 md:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Connect
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {safeSocials.map((social) => {
                const isExternal = social.safeUrl.startsWith('http');
                return (
                  <a
                    key={`${social.platform}-${social.label}`}
                    href={social.safeUrl}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    aria-label={social.label}
                    title={social.label}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)] transition-colors"
                  >
                    {renderSocialIcon(social.platform)}
                  </a>
                );
              })}
            </div>
            {pwa && !pwa.isStandalone && (
              <button
                type="button"
                onClick={() => void pwa.triggerInstall()}
                className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {currentYear} {settings.siteName}. All rights reserved.
          </p>
          <p>Built with Next.js</p>
        </div>
      </div>
    </footer>
  );
}
