'use client';

import { useEffect } from 'react';

type NavigatorWithBadge = {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * Synchronizes the OS / Home-Screen PWA app icon badge with the combined count of
 * unread inquiries and pending LinkedIn reviews. Gracefully no-ops where unsupported.
 */
export function useAppBadge(count: number) {
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as unknown as NavigatorWithBadge;
    const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;

    if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(safeCount).catch(() => undefined);
    } else if (safeCount === 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => undefined);
    }
  }, [count]);
}
