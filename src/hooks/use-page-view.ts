'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import type { DeviceType } from '@/lib/validators/tracking';

function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth;
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Lightweight, privacy-first page-view tracker hook.
 * Sends path, referrer, and coarse device type on route changes without storing PII.
 */
export function usePageView(): void {
  const pathname = usePathname();
  const lastSentPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    if (lastSentPathRef.current === pathname) return;
    lastSentPathRef.current = pathname;

    const controller = new AbortController();
    const payload = {
      path: pathname,
      referrer: typeof document !== 'undefined' ? document.referrer || '' : '',
      deviceType: detectDeviceType(),
    };

    void apiClient
      .post(API_ROUTES.PUBLIC_TRACK, payload, {
        signal: controller.signal,
        timeoutMs: 6000,
      })
      .catch(() => {
        // Tracking is strictly non-blocking and must never disrupt the user experience.
      });

    return () => {
      controller.abort();
    };
  }, [pathname]);
}
