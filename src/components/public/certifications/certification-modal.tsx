'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { Award, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { formatMonthYear } from '@/lib/career-clock';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import type { CertificationItemData } from '@/types/credentials';

interface CertificationModalProps {
  item: CertificationItemData | null;
  onClose: () => void;
}

/**
 * Accessible fullscreen modal inspecting a full-size certificate image and credential details.
 */
export function CertificationModal({ item, onClose }: CertificationModalProps) {
  const reduced = usePrefersReducedMotion();
  const [failedId, setFailedId] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [item, onClose]);

  const imageSrc = item?.image
    ? isCloudinaryUrl(item.image)
      ? buildCloudinaryImageUrl(item.image, { width: 1600, quality: 'auto', format: 'auto' })
      : item.image
    : '';
  const hasFailed = Boolean(item && failedId === item.id);
  const hasVerifyUrl = Boolean(item && isSafeHttpUrl(item.credentialUrl));

  return (
    <AnimatePresence>
      {item && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Certificate: ${item.title}`}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#050A14]/88 backdrop-blur-md"
          />

          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-3xl overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.issuer} · Verified Credential</span>
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                  {item.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close certificate preview"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative aspect-[4/3] max-h-[60vh] w-full bg-[#050A14]">
              {imageSrc && !hasFailed ? (
                <Image
                  src={imageSrc}
                  alt={`${item.title} full certificate`}
                  fill
                  sizes="(max-width: 768px) 100vw, 768px"
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedId(item.id)}
                  className="object-contain"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <Award className="h-10 w-10 text-teal-400" aria-hidden="true" />
                  <p className="text-sm text-[var(--text-secondary)]">{item.title}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] px-5 py-4 sm:px-6">
              <div className="space-y-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                <p>
                  Issued {formatMonthYear(item.issueDate)}
                  {item.expiryDate ? ` · Expires ${formatMonthYear(item.expiryDate)}` : ' · No expiration'}
                </p>
                {item.credentialId && <p>Credential ID: {item.credentialId}</p>}
              </div>

              {hasVerifyUrl && (
                <a
                  href={item.credentialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-md)] bg-accent-gradient px-4 py-2 text-xs font-semibold text-[#050A14] whitespace-nowrap transition-opacity hover:opacity-95"
                >
                  <span>Verify Credential</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
