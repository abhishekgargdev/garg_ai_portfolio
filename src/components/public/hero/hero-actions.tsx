'use client';

import { useState } from 'react';
import {
  Download,
  Github,
  Globe,
  Linkedin,
  Mail,
  MessageSquare,
  Twitter,
  Youtube,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { HttpClientError } from '@/lib/http';
import { sanitizeUrl } from '@/lib/utils';
import { MagneticButton } from '@/components/motion';
import { Button, useToast } from '@/components/ui';
import type { ProfileCta, ProfileResume, ProfileSocial } from '@/types/profile';

interface HeroActionsProps {
  ctaPrimary: ProfileCta;
  ctaSecondary: ProfileCta;
  resume: ProfileResume;
  socials: ProfileSocial[];
}

function renderSocialIcon(platform: ProfileSocial['platform']) {
  switch (platform) {
    case 'github':
      return <Github className="h-[18px] w-[18px]" aria-hidden="true" />;
    case 'linkedin':
      return <Linkedin className="h-[18px] w-[18px]" aria-hidden="true" />;
    case 'email':
      return <Mail className="h-[18px] w-[18px]" aria-hidden="true" />;
    case 'x':
      return <Twitter className="h-[18px] w-[18px]" aria-hidden="true" />;
    case 'youtube':
      return <Youtube className="h-[18px] w-[18px]" aria-hidden="true" />;
    default:
      return <Globe className="h-[18px] w-[18px]" aria-hidden="true" />;
  }
}

/**
 * Hero CTA button group (magnetic tracked Resume Download + Contact scroll button)
 * paired with circular social icon actions.
 */
export function HeroActions({ ctaPrimary, ctaSecondary, resume, socials }: HeroActionsProps) {
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();
  const [downloading, setDownloading] = useState(false);

  const handleResumeDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const targetEndpoint = ctaPrimary.href.startsWith('/api/')
        ? ctaPrimary.href
        : API_ROUTES.PUBLIC_RESUME_DOWNLOAD;
      const separator = targetEndpoint.includes('?') ? '&' : '?';
      const downloadEndpoint = `${targetEndpoint}${separator}format=pdf&source=hero`;

      const response = await fetch(downloadEndpoint, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });

      if (!response.ok) {
        let errorMessage = 'Unable to generate resume right now.';
        const contentType = response.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          const errJson = (await response.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          if (errJson?.error?.message) {
            errorMessage = errJson.error.message;
          }
        }
        throw new HttpClientError(errorMessage, response.status);
      }

      const disposition = response.headers.get('content-disposition') ?? '';
      const filenameMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
      const filename = filenameMatch?.[1]?.trim() || 'Abhishek-Garg-Resume.pdf';

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);

      toast({
        variant: 'success',
        title: 'Resume downloaded',
        description: `${filename} saved to your device.`,
      });
    } catch (error) {
      const message =
        error instanceof HttpClientError
          ? error.message
          : 'Unable to download the resume right now.';
      toast({
        variant: 'error',
        title: 'Resume unavailable',
        description: message,
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleContactClick = () => {
    const targetId = ctaSecondary.href.replace(/^\/?#/, '') || 'contact';
    const element = document.getElementById(targetId);
    if (element) {
      element.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#${targetId}`);
      }
      return;
    }

    const emailSocial = socials.find((s) => s.platform === 'email');
    const safeMailto = sanitizeUrl(emailSocial?.url);
    if (safeMailto) {
      window.location.href = safeMailto;
      return;
    }

    toast({
      variant: 'info',
      title: 'Contact section coming soon',
      description: 'Publish the Contact section in Admin to enable direct scroll navigation.',
    });
  };

  const safeSocials = socials
    .filter((social) => !social.url.startsWith('TODO-VERIFY'))
    .map((social) => ({
      ...social,
      safeUrl: sanitizeUrl(social.url),
    }))
    .filter((social): social is typeof social & { safeUrl: string } => Boolean(social.safeUrl));

  return (
    <div className="space-y-6 pt-2">
      <div className="flex flex-wrap items-center justify-center gap-3.5 lg:justify-start">
        {resume.enabled && (
          <MagneticButton>
            <Button
              type="button"
              variant="primary"
              size="lg"
              isLoading={downloading}
              onClick={handleResumeDownload}
              className="group min-h-[46px] px-6 shadow-[var(--shadow-glow)]"
            >
              <Download
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5"
                aria-hidden="true"
              />
              <span>{ctaPrimary.label}</span>
            </Button>
          </MagneticButton>
        )}

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleContactClick}
          className="surface-glass min-h-[46px] px-6 hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-glow)]"
        >
          <MessageSquare className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
          <span>{ctaSecondary.label}</span>
        </Button>
      </div>

      {safeSocials.length > 0 && (
        <div
          aria-label="Social links"
          className="flex flex-wrap items-center justify-center gap-3 lg:justify-start"
        >
          {safeSocials.map((social) => {
            const isExternal = social.safeUrl.startsWith('http');
            return (
              <a
                key={`${social.platform}-${social.safeUrl}`}
                href={social.safeUrl}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                aria-label={social.platform}
                title={social.platform}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] backdrop-blur-md transition-all duration-200 hover:-translate-y-1 hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)] hover:shadow-[var(--shadow-glow)]"
              >
                {renderSocialIcon(social.platform)}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
