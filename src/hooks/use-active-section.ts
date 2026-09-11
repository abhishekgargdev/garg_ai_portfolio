'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NAV_SCROLL } from '@/constants/navigation';
import { pickActiveSectionFromEntries } from '@/lib/navigation/filter';
import type { ResolvedNavItem } from '@/types/navigation';

interface UseActiveSectionResult {
  activeKey: string | null;
  activeItem: ResolvedNavItem | null;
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
  // Route fallbacks for nested sub-pages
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
 * Tracks the currently active section on `/` via IntersectionObserver, or matches the current route
 * on non-home pages. Also produces a throttled polite screen-reader announcement string.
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
  const [announcement, setAnnouncement] = useState('');
  const lastAnnouncedAtRef = useRef(0);
  const manualLockUntilRef = useRef(0);
  const entriesSnapshotRef = useRef<
    Map<string, { id: string; isIntersecting: boolean; top: number; intersectionRatio: number }>
  >(new Map());

  const routeActiveKey = useMemo(() => matchRouteKey(items, pathname), [items, pathname]);
  const activeKey = isHome ? (homeActiveKey ?? items[0]?.key ?? null) : routeActiveKey;

  const activeItem = useMemo(
    () => items.find((item) => item.key === activeKey) ?? items[0] ?? null,
    [items, activeKey],
  );

  const setManualActiveKey = useCallback((key: string) => {
    manualLockUntilRef.current = Date.now() + 700;
    setHomeActiveKey(key);
  }, []);

  useEffect(() => {
    if (!isHome || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const sectionToItemKey = new Map<string, string>();
    const elements: HTMLElement[] = [];

    for (const item of items) {
      if (!item.sectionId) continue;
      const el = document.getElementById(item.sectionId);
      if (el) {
        sectionToItemKey.set(item.sectionId, item.key);
        elements.push(el);
      }
    }

    if (elements.length === 0) return;

    const snapshot = entriesSnapshotRef.current;
    snapshot.clear();

    const observer = new IntersectionObserver(
      (observedEntries) => {
        for (const entry of observedEntries) {
          const itemKey = sectionToItemKey.get(entry.target.id);
          if (!itemKey) continue;
          snapshot.set(itemKey, {
            id: itemKey,
            isIntersecting: entry.isIntersecting,
            top: entry.boundingClientRect.top,
            intersectionRatio: entry.intersectionRatio,
          });
        }

        if (Date.now() < manualLockUntilRef.current) return;

        setHomeActiveKey((prev) =>
          pickActiveSectionFromEntries(Array.from(snapshot.values()), prev),
        );
      },
      {
        rootMargin: '-18% 0px -62% 0px',
        threshold: [0, 0.15, 0.4, 0.7],
      },
    );

    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      snapshot.clear();
    };
    // Depend on stable serialized section IDs rather than the items array identity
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
    announcement,
    setManualActiveKey,
  };
}
