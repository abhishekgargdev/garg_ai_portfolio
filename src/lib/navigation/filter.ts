import {
  DEFAULT_NAVIGATION_CONFIG,
  MAX_DOCK_ITEMS,
  NAV_GROUP_META,
  NAV_GROUPS,
  type NavGroup,
} from '@/constants/navigation';
import type {
  CommandPaletteItem,
  NavigationConfig,
  NavItemConfig,
  ResolvedNavItem,
} from '@/types/navigation';

/**
 * Safely merges partial/stored navigation config with built-in defaults so corrupt or missing
 * settings never break public navigation.
 */
export function normalizeNavigationConfig(
  raw?: Partial<NavigationConfig> | null,
): NavigationConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_NAVIGATION_CONFIG,
      navItems: DEFAULT_NAVIGATION_CONFIG.navItems.map((item) => ({ ...item })),
    };
  }

  const navItems =
    Array.isArray(raw.navItems) && raw.navItems.length > 0
      ? raw.navItems.map((item, idx) => ({
          key: item.key,
          label: item.label,
          ...(item.sectionId ? { sectionId: item.sectionId } : {}),
          ...(item.route ? { route: item.route } : {}),
          icon: item.icon ?? 'compass',
          group: item.group ?? 'story',
          description: item.description ?? '',
          priority: Number.isFinite(item.priority) ? item.priority : idx + 1,
          visible: item.visible !== false,
          showInDock: Boolean(item.showInDock),
        }))
      : DEFAULT_NAVIGATION_CONFIG.navItems.map((item) => ({ ...item }));

  return {
    navItems,
    navStyle: raw.navStyle === 'classic' ? 'classic' : 'island',
    maxPrimaryItems:
      typeof raw.maxPrimaryItems === 'number' && raw.maxPrimaryItems >= 2 && raw.maxPrimaryItems <= 8
        ? Math.floor(raw.maxPrimaryItems)
        : DEFAULT_NAVIGATION_CONFIG.maxPrimaryItems,
    ctaLabel: raw.ctaLabel?.trim() || DEFAULT_NAVIGATION_CONFIG.ctaLabel,
    ctaTarget: raw.ctaTarget?.trim() || DEFAULT_NAVIGATION_CONFIG.ctaTarget,
    showDotRail:
      typeof raw.showDotRail === 'boolean'
        ? raw.showDotRail
        : DEFAULT_NAVIGATION_CONFIG.showDotRail,
    showCommandPalette:
      typeof raw.showCommandPalette === 'boolean'
        ? raw.showCommandPalette
        : DEFAULT_NAVIGATION_CONFIG.showCommandPalette,
    showProgressRing:
      typeof raw.showProgressRing === 'boolean'
        ? raw.showProgressRing
        : DEFAULT_NAVIGATION_CONFIG.showProgressRing,
  };
}

export interface ResolveNavOptions {
  /** Active non-empty section keys on the portfolio home page */
  activeSections?: readonly string[];
  /** Whether the public Activity Calendar is enabled in admin settings */
  publicCalendarEnabled?: boolean;
  /** Whether we are currently on `/` */
  isHome?: boolean;
}

/**
 * Filters out hidden items and items whose backing portfolio section is empty or disabled,
 * then sorts by ascending priority (1 = highest).
 */
export function resolveVisibleNavItems(
  config: NavigationConfig,
  options: ResolveNavOptions = {},
): ResolvedNavItem[] {
  const { activeSections, publicCalendarEnabled = true, isHome = true } = options;
  const activeSet =
    activeSections && activeSections.length > 0 ? new Set<string>(activeSections) : null;

  const filtered = config.navItems.filter((item) => {
    if (!item.visible) return false;
    if (item.key === 'activity' && !publicCalendarEnabled) return false;

    // If item links strictly to a home section (no standalone route) and activeSections is known,
    // hide it automatically when that section is empty or hidden.
    if (activeSet && item.sectionId && !item.route) {
      return activeSet.has(item.sectionId);
    }

    // If item has both sectionId and route (e.g. articles or contact), keep it if route exists
    // OR section is active. For activity we already checked publicCalendarEnabled above.
    if (activeSet && item.sectionId && item.key !== 'activity' && !item.route) {
      return activeSet.has(item.sectionId);
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => a.priority - b.priority);

  return sorted.map((item) => {
    let href = '/';
    if (item.sectionId && isHome) {
      href = `#${item.sectionId}`;
    } else if (item.route && !isHome) {
      href = item.route;
    } else if (item.sectionId) {
      href = `/#${item.sectionId}`;
    } else if (item.route) {
      href = item.route;
    }
    return { ...item, href };
  });
}

/**
 * Resolves up to 4 items pinned to the mobile bottom dock (preserving priority order).
 */
export function resolveDockItems(items: ResolvedNavItem[]): ResolvedNavItem[] {
  const pinned = items.filter((item) => item.showInDock);
  if (pinned.length >= MAX_DOCK_ITEMS) {
    return pinned.slice(0, MAX_DOCK_ITEMS);
  }
  const seen = new Set(pinned.map((i) => i.key));
  const padded = [...pinned];
  for (const item of items) {
    if (padded.length >= MAX_DOCK_ITEMS) break;
    if (!seen.has(item.key)) {
      padded.push(item);
      seen.add(item.key);
    }
  }
  return padded;
}

/**
 * Groups resolved nav items by NavGroup in canonical group order, omitting empty groups.
 */
export function groupNavItems(
  items: ResolvedNavItem[],
): Array<{ group: NavGroup; label: string; description: string; items: ResolvedNavItem[] }> {
  const map = new Map<NavGroup, ResolvedNavItem[]>();
  for (const item of items) {
    const list = map.get(item.group) ?? [];
    list.push(item);
    map.set(item.group, list);
  }

  return NAV_GROUPS.map((group) => ({
    group,
    label: NAV_GROUP_META[group].label,
    description: NAV_GROUP_META[group].description,
    items: map.get(group) ?? [],
  })).filter((g) => g.items.length > 0);
}

/**
 * Computes which priority-sorted items fit inside `availableWidth` without wrapping.
 * Exported as a pure function so `usePriorityNav` and unit tests share exact math.
 */
export function computePriorityOverflow<T extends Pick<NavItemConfig, 'key' | 'priority'>>(
  items: readonly T[],
  itemWidths: Readonly<Record<string, number>>,
  availableWidth: number,
  options: {
    maxPrimaryItems: number;
    moreButtonWidth: number;
    gapPx: number;
  },
): { primary: T[]; overflow: T[] } {
  if (items.length === 0) {
    return { primary: [], overflow: [] };
  }

  const ordered = [...items].sort((a, b) => a.priority - b.priority);
  const cap = Math.max(0, Math.min(ordered.length, options.maxPrimaryItems));

  // Fast path: check if all `cap` items fit without needing the More button (when cap === ordered.length)
  const needsMoreAlways = ordered.length > cap;
  const budgetWithoutMore = Math.max(0, availableWidth);
  const budgetWithMore = Math.max(
    0,
    availableWidth - options.moreButtonWidth - options.gapPx,
  );

  const fitCountForBudget = (budget: number, maxCount: number): number => {
    let used = 0;
    let count = 0;
    for (let i = 0; i < maxCount; i += 1) {
      const w = itemWidths[ordered[i].key] ?? 84;
      const nextUsed = count === 0 ? w : used + options.gapPx + w;
      if (nextUsed <= budget) {
        used = nextUsed;
        count += 1;
      } else {
        break;
      }
    }
    return count;
  };

  if (!needsMoreAlways) {
    const allFit = fitCountForBudget(budgetWithoutMore, ordered.length);
    if (allFit === ordered.length) {
      return { primary: ordered, overflow: [] };
    }
  }

  const visibleCount = fitCountForBudget(budgetWithMore, cap);
  return {
    primary: ordered.slice(0, visibleCount),
    overflow: ordered.slice(visibleCount),
  };
}

/**
 * Lightweight fuzzy subsequence + token matcher for Command Palette search.
 * Scores exact prefix matches highest, followed by substring and compact ordered subsequence matches.
 */
export function scoreFuzzyMatch(
  text: string,
  query: string,
  allowSubsequence = true,
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const hay = text.toLowerCase();
  if (hay === q) return 100;
  if (hay.startsWith(q)) return 90;
  const idx = hay.indexOf(q);
  if (idx !== -1) return 75 - Math.min(25, idx);

  if (!allowSubsequence) return 0;

  // Compact ordered subsequence fuzzy match (e.g. "prj" -> "Projects")
  let qi = 0;
  let firstIdx = -1;
  let lastIdx = -1;
  let consecutive = 0;
  let maxConsecutive = 0;
  for (let hi = 0; hi < hay.length && qi < q.length; hi += 1) {
    if (hay[hi] === q[qi]) {
      if (firstIdx === -1) firstIdx = hi;
      lastIdx = hi;
      qi += 1;
      consecutive += 1;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
  }
  if (qi < q.length) return 0;
  const span = lastIdx - firstIdx + 1;
  if (span > Math.max(q.length * 3, q.length + 4)) return 0;
  return 30 + maxConsecutive * 5;
}

/**
 * Filters and ranks Command Palette items by fuzzy query match.
 * Intentionally excludes any admin routes/actions by construction.
 */
export function filterCommandPaletteItems(
  items: readonly CommandPaletteItem[],
  query: string,
): CommandPaletteItem[] {
  const trimmed = query.trim();
  if (!trimmed) return [...items];

  const scored: Array<{ item: CommandPaletteItem; score: number }> = [];
  for (const item of items) {
    const bestScore = Math.max(
      scoreFuzzyMatch(item.label, trimmed, true) * 1.2,
      scoreFuzzyMatch(item.description, trimmed, false) * 0.8,
      ...item.keywords.map((kw) => scoreFuzzyMatch(kw, trimmed, true)),
    );
    if (bestScore > 0) {
      scored.push({ item, score: bestScore });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label));
  return scored.map((entry) => entry.item);
}

/**
 * Pure helper for keyboard roving focus index navigation in MegaMenu / CommandPalette.
 */
export function computeRovingIndex(
  currentIndex: number,
  total: number,
  key: string,
  columns = 1,
): number {
  if (total <= 0) return -1;
  const safeCurrent = currentIndex < 0 || currentIndex >= total ? 0 : currentIndex;

  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return total - 1;
    case 'ArrowRight':
      return (safeCurrent + 1) % total;
    case 'ArrowLeft':
      return (safeCurrent - 1 + total) % total;
    case 'ArrowDown':
      return (safeCurrent + Math.max(1, columns)) % total;
    case 'ArrowUp':
      return (safeCurrent - Math.max(1, columns) + total) % total;
    default:
      return safeCurrent;
  }
}

/**
 * Pure helper choosing the best active section from IntersectionObserver entries:
 * prefers the intersecting section closest to the top of the viewport.
 */
export function pickActiveSectionFromEntries(
  entries: ReadonlyArray<{
    id: string;
    isIntersecting: boolean;
    top: number;
    intersectionRatio: number;
  }>,
  fallbackId: string | null,
): string | null {
  const visible = entries.filter((e) => e.isIntersecting);
  if (visible.length === 0) return fallbackId;

  visible.sort((a, b) => {
    const distA = Math.abs(a.top);
    const distB = Math.abs(b.top);
    if (Math.abs(distA - distB) > 24) {
      return distA - distB;
    }
    return b.intersectionRatio - a.intersectionRatio;
  });

  return visible[0]?.id ?? fallbackId;
}

export interface ScrollSectionRect {
  id: string;
  top: number;
  bottom: number;
}

/**
 * Pure scroll-spy selector given sections ordered top-to-bottom by document position.
 * Picks the last section whose top edge has crossed `triggerLinePx`, with clean
 * bottom-of-page handling so the final visible section activates near the footer.
 */
export function pickActiveSectionByScroll(
  sections: ReadonlyArray<ScrollSectionRect>,
  triggerLinePx: number,
  options: { isNearBottom?: boolean; viewportHeight?: number; fallbackId?: string | null } = {},
): string | null {
  const { isNearBottom = false, viewportHeight = 900, fallbackId = null } = options;
  if (sections.length === 0) return fallbackId;

  if (isNearBottom) {
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      if (sections[i].top < viewportHeight * 0.9) {
        return sections[i].id;
      }
    }
    return sections[sections.length - 1].id;
  }

  let candidate: string | null = null;
  for (const sec of sections) {
    if (sec.top <= triggerLinePx && sec.bottom > 40) {
      candidate = sec.id;
    } else if (sec.top <= triggerLinePx) {
      candidate = sec.id;
    }
  }

  return candidate ?? sections[0]?.id ?? fallbackId;
}
