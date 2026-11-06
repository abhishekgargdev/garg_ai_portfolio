'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarRange, ClipboardCheck, Image as ImageIcon, Newspaper, Share2, Sparkles, Target, UserCheck } from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { cn } from '@/lib/utils';
import type { ImageWorklistResponse } from '@/types/linkedin-images';

export interface LinkedinSubnavProps {
  reviewCountOverride?: number;
}

const SUBNAV_ITEMS = [
  { href: ADMIN_ROUTES.LINKEDIN, label: 'Studio', icon: Share2, exact: true },
  { href: ADMIN_ROUTES.LINKEDIN_PLAN, label: 'Content Plan', icon: CalendarRange, exact: false },
  { href: ADMIN_ROUTES.LINKEDIN_REVIEW, label: 'Review Queue', icon: ClipboardCheck, exact: false, isReview: true },
  { href: ADMIN_ROUTES.LINKEDIN_NEWS, label: 'News Engine', icon: Newspaper, exact: false },
  { href: ADMIN_ROUTES.LINKEDIN_IMAGES, label: 'Post Images', icon: ImageIcon, exact: false, isImages: true },
  { href: ADMIN_ROUTES.CALENDAR_CELEBRATIONS, label: 'Celebrations', icon: Sparkles, exact: false },
  { href: ADMIN_ROUTES.LINKEDIN_PROFILE, label: 'Profile Sync', icon: UserCheck, exact: false },
  { href: ADMIN_ROUTES.TARGETS, label: 'Targets', icon: Target, exact: false },
];

export function LinkedinSubnav({ reviewCountOverride }: LinkedinSubnavProps) {
  const pathname = usePathname();
  const reviewCountApi = useApi<{ pendingCount: number }>(
    reviewCountOverride === undefined ? `${API_ROUTES.ADMIN_LINKEDIN_REVIEW}?countOnly=1` : null,
  );
  const imageWorklistApi = useApi<ImageWorklistResponse>(
    `${API_ROUTES.ADMIN_LINKEDIN_IMAGES}?days=14&status=needs_attention`,
  );
  const pendingCount = reviewCountOverride ?? reviewCountApi.data?.pendingCount ?? 0;
  const missingImagesCount =
    (imageWorklistApi.data?.summary?.needsImage ?? 0) +
    (imageWorklistApi.data?.summary?.promptReady ?? 0);

  return (
    <nav
      aria-label="LinkedIn workspace sections"
      className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
    >
      {SUBNAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] px-3.5 py-2 text-xs font-semibold transition-colors',
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
            {item.isReview && pendingCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/40">
                {pendingCount}
              </span>
            )}
            {item.isImages && missingImagesCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 border border-sky-500/40">
                {missingImagesCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
