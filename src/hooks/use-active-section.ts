'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NAV_SCROLL } from '@/constants/navigation';
import { pickActiveSectionByScroll } from '@/lib/navigation/filter';
import type { ResolvedNavItem } from '@/types/navigation';

interface UseActiveSectionResult {
  activeKey: string | null;
  activeItem: ResolvedNavItem | null;
  /** Nav items sorted in actual vertical page order on `/` (used by DotRail) */
  orderedItems: ResolvedNavItem[];
  announcement: string;
  setManualActiveKey: (key: string) => void;
}

function matchRouteKey(items: readonly ResolvedNavItem[], pathname: string): string | null {
  if (pathname === '/') return items[0]?.key ?? null;
  for (const item of items) {
    if (!item.route) continue;
    if (pathname === item.route || pathname.startsWith(`${item.route}/`)) {
      return item.key;
    }
  }
  if (pathname.startsWith('/projects')) {
    return items.find((i) => i.key === 'projects')?.key ?? null;
  }
  if (pathname.startsWith('/articles')) {
    return items.find((i) => i.key === 'articles')?.key ?? null;
  }
  if (pathname.startsWith('/activity')) {
    return items.find((i) => i.key === 'activity')?.key ?? null;
  }
  if (pathname.startsWith('/contact')) {
    return items.find((i) => i.key === 'contact')?.key ?? null;
  }
  return null;
}

/**
 * Tracks the currently active section on `/` via rAF-throttled scroll/resize geometry,
 * IntersectionObserver, and MutationObserver (to catch async Suspense-streamed sections),
 * or matches the active route on non-home pages.
 */
export function useActiveSection(
  items: readonly ResolvedNavItem[],
  pathname: string,
): UseActiveSectionResult {
  const isHome = pathname === '/';
  const sectionIdsKey = useMemo(
    () => items.map((item) => `${item.key}:${item.sectionId ?? ''}`).join('|'),
    [items],
  );

  const [homeActiveKey, setHomeActiveKey] = useState<string | null>(() => items[0]?.key ?? null);
  const [domOrderKeys, setDomOrderKeys] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const lastAnnouncedAtRef = useRef(0);
  const manualLockUntilRef = useRef(0);

  const routeActiveKey = useMemo(() => matchRouteKey(items, pathname), [items, pathname]);
  const activeKey = isHome ? (homeActiveKey ?? items[0]?.key ?? null) : routeActiveKey;

  const activeItem = useMemo(
    () => items.find((item) => item.key === activeKey) ?? items[0] ?? null,
    [items, activeKey],
  );

  const orderedItems = useMemo(() => {
    if (!isHome || domOrderKeys.length === 0) return [...items];
    const orderRank = new Map<string, number>();
    domOrderKeys.forEach((key, idx) => orderRank.set(key, idx));
    return [...items].sort((a, b) => {
      const rankA = orderRank.get(a.key);
      const rankB = orderRank.get(b.key);
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return a.priority - b.priority;
    });
  }, [domOrderKeys, isHome, items]);

  const setManualActiveKey = useCallback((key: string) => {
    manualLockUntilRef.current = Date.now() + 900;
    setHomeActiveKey(key);
  }, []);

  useEffect(() => {
    if (!isHome || typeof window === 'undefined') {
      return;
    }

    let rafId = 0;
    let mutationRafId = 0;

    const collectRenderedSections = () => {
      const candidates: Array<{
        key: string;
        top: number;
        bottom: number;
        absTop: number;
      }> = [];

      for (const item of items) {
        if (!item.sectionId) continue;
        const el = document.getElementById(item.sectionId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        // Skip hidden/collapsed elements
        if (rect.height === 0 && rect.width === 0) continue;
        candidates.push({
          key: item.key,
          top: rect.top,
          bottom: rect.bottom,
          absTop: rect.top + window.scrollY,
        });
      }

      candidates.sort((a, b) => a.absTop - b.absTop);
      return candidates;
    };

    const syncActiveSection = () => {
      rafId = 0;
      const candidates = collectRenderedSections();
      if (candidates.length === 0) return;

      const nextOrderKeys = candidates.map((c) => c.key);
      setDomOrderKeys((prev) => {
        if (
          prev.length === nextOrderKeys.length &&
          nextOrderKeys.every((k, i) => prev[i] === k)
        ) {
          return prev;
        }
        return nextOrderKeys;
      });

      if (Date.now() < manualLockUntilRef.current) return;

      const triggerLinePx = Math.max(
        NAV_SCROLL.ISLAND_OFFSET_PX + 28,
        Math.min(window.innerHeight * 0.36, 300),
      );
      const isNearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;

      const nextKey = pickActiveSectionByScroll(
        candidates.map((c) => ({ id: c.key, top: c.top, bottom: c.bottom })),
        triggerLinePx,
        {
          isNearBottom,
          viewportHeight: window.innerHeight,
          fallbackId: candidates[0]?.key ?? null,
        },
      );

      if (nextKey) {
        setHomeActiveKey((prev) => (prev === nextKey ? prev : nextKey));
      }
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncActiveSection);
    };

    const onUserScrollIntent = () => {
      manualLockUntilRef.current = 0;
      scheduleSync();
    };

    // Initial measurement + delayed catches for streamed Suspense boundaries
    scheduleSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('hashchange', scheduleSync, { passive: true });
    window.addEventListener('wheel', onUserScrollIntent, { passive: true });
    window.addEventListener('touchstart', onUserScrollIntent, { passive: true });

    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      const targetRoot = document.getElementById('main-content') ?? document.body;
      mutationObserver = new MutationObserver(() => {
        if (mutationRafId !== 0) return;
        mutationRafId = window.requestAnimationFrame(() => {
          mutationRafId = 0;
          syncActiveSection();
        });
      });
      mutationObserver.observe(targetRoot, { childList: true, subtree: true });
    }

    return () => {
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('hashchange', scheduleSync);
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchstart', onUserScrollIntent);
      mutationObserver?.disconnect();
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (mutationRafId !== 0) window.cancelAnimationFrame(mutationRafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHome, sectionIdsKey]);

  useEffect(() => {
    if (!activeItem) return;
    const now = Date.now();
    const waitMs = Math.max(0, NAV_SCROLL.ANNOUNCE_THROTTLE_MS - (now - lastAnnouncedAtRef.current));
    const timer = window.setTimeout(() => {
      lastAnnouncedAtRef.current = Date.now();
      setAnnouncement(`Current section: ${activeItem.label}`);
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [activeItem]);

  return {
    activeKey,
    activeItem,
    orderedItems,
    announcement,
    setManualActiveKey,
  };
}
