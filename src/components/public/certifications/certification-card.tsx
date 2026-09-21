'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  Award,
  Calendar,
  Expand,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { formatMonthYear } from '@/lib/career-clock';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { getInitials } from '@/lib/credentials';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import type { CertificationItemData } from '@/types/credentials';

interface CertificationCardProps {
  item: CertificationItemData;
  onInspect: (item: CertificationItemData) => void;
}

/**
 * Certification card featuring certificate thumbnail, issuer emblem, Verified badge,
 * date metadata, skills, safe Verify link, and click-to-zoom modal trigger.
 */
export function CertificationCard({ item, onInspect }: CertificationCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const thumbSrc = item.image
    ? isCloudinaryUrl(item.image)
      ? buildCloudinaryImageUrl(item.image, { width: 720, quality: 'auto', format: 'auto' })
      : item.image
    : '';
  const issuerLogoSrc = item.issuerLogo
    ? isCloudinaryUrl(item.issuerLogo)
      ? buildCloudinaryImageUrl(item.issuerLogo, { width: 80, quality: 'auto' })
      : item.issuerLogo
    : '';
  const hasVerifyUrl = isSafeHttpUrl(item.credentialUrl);
  const issueLabel = formatMonthYear(item.issueDate);
  const expiryLabel = item.expiryDate ? formatMonthYear(item.expiryDate) : '';

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-xl)] surface-glass transition-all duration-200 hover:border-[var(--accent-solid)]/50 hover:shadow-[var(--shadow-glow)]">
      <button
        type="button"
        onClick={() => onInspect(item)}
        aria-label={`View full certificate for ${item.title}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-elevated)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-solid)] cursor-pointer"
      >
        {thumbSrc && !imageFailed ? (
          <Image
            src={thumbSrc}
            alt={`${item.title} certificate`}
            fill
            loading="lazy"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            placeholder="blur"
            blurDataURL={IMAGE_BLUR_DATA_URL}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0B1426] via-[#11203A] to-[#0B2A30] px-4 text-center">
            <Award className="h-8 w-8 text-teal-400/80" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-300">{item.issuer}</span>
          </div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050A14]/85 via-transparent to-[#050A14]/35"
        />

        <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-emerald-400/35 bg-[#050A14]/75 px-2.5 py-1 text-[11px] font-medium text-emerald-300 backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Verified</span>
          </span>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[#050A14]/75 text-slate-200 backdrop-blur-sm transition-colors group-hover:text-teal-300">
            <Expand className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-bold text-[var(--accent-solid)]">
            {issuerLogoSrc ? (
              <Image
                src={issuerLogoSrc}
                alt={`${item.issuer} logo`}
                fill
                sizes="32px"
                referrerPolicy="no-referrer"
                className="object-contain p-1"
              />
            ) : (
              <span>{getInitials(item.issuer)}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[var(--text-secondary)]">
              {item.issuer}
            </p>
            <p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] tabular-nums">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              <span>
                {issueLabel}
                {expiryLabel ? ` · Exp ${expiryLabel}` : ''}
              </span>
            </p>
          </div>
        </div>

        <h3 className="mt-3 text-base font-semibold leading-snug text-[var(--text-primary)] [text-wrap:balance]">
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="text-left hover:text-[var(--accent-solid)] transition-colors cursor-pointer"
          >
            {item.title}
          </button>
        </h3>

        {item.skills.length > 0 && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
            {item.skills.join(' · ')}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 mt-4">
          <span className="truncate text-[11px] text-[var(--text-muted)] tabular-nums">
            {item.credentialId ? `ID: ${item.credentialId}` : 'Digital Credential'}
          </span>

          {hasVerifyUrl && (
            <a
              href={item.credentialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-solid)] whitespace-nowrap hover:underline underline-offset-4"
            >
              <span>Verify</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
