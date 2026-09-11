'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { ArrowUpRight, LayoutGrid, Mail, Search } from 'lucide-react';
import { NAV_EVENTS, NAV_SCROLL } from '@/constants/navigation';
import { ThemeToggle } from '@/components/ui';
import { useActiveSection } from '@/hooks/use-active-section';
import { usePriorityNav } from '@/hooks/use-priority-nav';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScrollDirection } from '@/hooks/use-scroll-direction';
import {
  normalizeNavigationConfig,
  resolveDockItems,
  resolveVisibleNavItems,
} from '@/lib/navigation/filter';
import { cn } from '@/lib/utils';
import type { NavigationConfig, ResolvedNavItem } from '@/types/navigation';
import { ClassicNavbar } from './classic-navbar';
import { DotRail } from './dot-rail';
import { MegaMenu } from './mega-menu';
import { MobileDock } from './mobile-dock';
import { MobileSheet } from './mobile-sheet';
import { MoreMenu } from './more-menu';
import { PriorityLinks } from './priority-links';
import { ScrollProgressRing } from './scroll-progress-ring';

const CommandPalette = dynamic(() => import('./command-palette'), {
  ssr: false,
});

export interface IslandNavProps {
  siteName?: string;
  navigation?: Partial<NavigationConfig> | null;
  activeSections?: readonly string[];
  publicCalendarEnabled?: boolean;
}

/**
 * Smart Island Navigation system:
 * - Desktop (>= 1024px) & Tablet (768–1023px): centered floating glass pill with scroll morph,
 *   Priority+ inline links, overflow More dropdown, MegaMenu, Ctrl+K Command Palette, and CTA.
 * - Wide Desktop (>= 1280px): optional right-edge DotRail.
 * - Mobile (< 768px): slim transparent top bar (no hamburger) + fixed bottom MobileDock + swipeable MobileSheet.
 * - Classic fallback when `navStyle === 'classic'`.
 */
export function IslandNav({
  siteName = 'Abhishek Garg',
  navigation,
  activeSections,
  publicCalendarEnabled = true,
}: IslandNavProps) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const isHome = pathname === '/';
  const reducedMotion = useReducedMotion();

  const config = useMemo(() => normalizeNavigationConfig(navigation), [navigation]);
  const visibleItems = useMemo(
    () =>
      resolveVisibleNavItems(config, {
        activeSections,
        publicCalendarEnabled,
        isHome,
      }),
    [config, activeSections, publicCalendarEnabled, isHome],
  );
  const dockItems = useMemo(() => resolveDockItems(visibleItems), [visibleItems]);

  const scroll = useScrollDirection(NAV_SCROLL.MORPH_THRESHOLD_PX);
  const { activeKey, activeItem, announcement, setManualActiveKey } = useActiveSection(
    visibleItems,
    pathname,
  );

  const [megaOpen, setMegaOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [islandHovered, setIslandHovered] = useState(false);
  const [islandFocused, setIslandFocused] = useState(false);
  const [trackedPathname, setTrackedPathname] = useState(pathname);

  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Close overlays cleanly when the route changes
  if (trackedPathname !== pathname) {
    setTrackedPathname(pathname);
    if (megaOpen) setMegaOpen(false);
    if (sheetOpen) setSheetOpen(false);
    if (commandOpen) setCommandOpen(false);
  }

  const { containerRef, measureRef, primaryItems, overflowItems } = usePriorityNav(visibleItems, {
    maxPrimaryItems: config.maxPrimaryItems,
    moreButtonWidth: 78,
    gapPx: 4,
  });

  // Global keyboard shortcut (Ctrl/Cmd + K) & custom event listeners
  useEffect(() => {
    if (!config.showCommandPalette) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMegaOpen(false);
        setSheetOpen(false);
        setCommandOpen((prev) => !prev);
      }
    };

    const onOpenPalette = () => {
      setMegaOpen(false);
      setSheetOpen(false);
      setCommandOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(NAV_EVENTS.OPEN_COMMAND_PALETTE, onOpenPalette);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(NAV_EVENTS.OPEN_COMMAND_PALETTE, onOpenPalette);
    };
  }, [config.showCommandPalette]);

  const scrollToElementWithOffset = useCallback(
    (sectionId: string, itemKey?: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return false;
      if (itemKey) setManualActiveKey(itemKey);
      const top = Math.max(
        0,
        target.getBoundingClientRect().top + window.scrollY - NAV_SCROLL.ISLAND_OFFSET_PX,
      );
      window.scrollTo({
        top,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      window.history.replaceState(null, '', `#${sectionId}`);
      return true;
    },
    [reducedMotion, setManualActiveKey],
  );

  const handleNavigateItem = useCallback(
    (item: ResolvedNavItem) => {
      if (isHome && item.sectionId) {
        const scrolledToSection = scrollToElementWithOffset(item.sectionId, item.key);
        if (!scrolledToSection && item.route) {
          router.push(item.route);
        }
        return;
      }
      if (item.href && item.href !== pathname) {
        router.push(item.href);
      }
    },
    [isHome, pathname, router, scrollToElementWithOffset],
  );

  const handleCtaClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (config.ctaTarget.startsWith('#')) {
        const targetId = config.ctaTarget.slice(1);
        if (isHome) {
          event.preventDefault();
          const ok = scrollToElementWithOffset(targetId, targetId);
          if (!ok) router.push(`/${config.ctaTarget}`);
        }
      }
    },
    [config.ctaTarget, isHome, router, scrollToElementWithOffset],
  );

  const handleOpenChatbot = useCallback(() => {
    window.dispatchEvent(new CustomEvent(NAV_EVENTS.OPEN_CHATBOT));
  }, []);

  const isCollapsed =
    config.navStyle === 'island' &&
    scroll.isPastMorph &&
    scroll.direction === 'down' &&
    !islandHovered &&
    !islandFocused &&
    !megaOpen;

  const ctaHref = config.ctaTarget.startsWith('#')
    ? isHome
      ? config.ctaTarget
      : `/${config.ctaTarget}`
    : config.ctaTarget;

  const hideMobileDock = scroll.isPastMorph && scroll.direction === 'down';
  const initialLetter = siteName.slice(0, 1).toUpperCase();

  return (
    <>
      {/* Accessible Skip-to-content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:border focus:border-[var(--border-accent)] focus:bg-[var(--bg-elevated)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--text-primary)] focus:shadow-[var(--shadow-elevated)]"
      >
        Skip to content
      </a>

      {/* Polite screen-reader section change announcer */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Desktop & Tablet Navigation (Island vs Classic) */}
      {config.navStyle === 'classic' ? (
        <>
          <ClassicNavbar
            siteName={siteName}
            config={config}
            items={visibleItems}
            activeKey={activeKey}
            isHome={isHome}
            scrolled={!scroll.isAtTop}
            megaOpen={megaOpen}
            reducedMotion={reducedMotion}
            menuTriggerRef={menuTriggerRef}
            onToggleMega={() => setMegaOpen((prev) => !prev)}
            onOpenCommandPalette={() => setCommandOpen(true)}
            onNavigateItem={handleNavigateItem}
            onCtaClick={handleCtaClick}
          />
          <div className="fixed inset-x-0 top-[68px] z-50 hidden px-4 md:block">
            <MegaMenu
              open={megaOpen}
              items={visibleItems}
              activeKey={activeKey}
              isHome={isHome}
              showCommandPalette={config.showCommandPalette}
              reducedMotion={reducedMotion}
              triggerRef={menuTriggerRef}
              onClose={() => setMegaOpen(false)}
              onNavigateItem={handleNavigateItem}
              onOpenChatbot={handleOpenChatbot}
              onOpenCommandPalette={() => setCommandOpen(true)}
            />
          </div>
        </>
      ) : (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-50 hidden flex-col items-center px-4 md:flex">
          <motion.header
            layout={!reducedMotion}
            transition={
              reducedMotion
                ? { duration: 0.14 }
                : { type: 'spring', stiffness: 360, damping: 32 }
            }
            onMouseEnter={() => setIslandHovered(true)}
            onMouseLeave={() => setIslandHovered(false)}
            onFocusCapture={() => setIslandFocused(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setIslandFocused(false);
              }
            }}
            className={cn(
              'pointer-events-auto flex h-[54px] max-w-[calc(100vw-32px)] items-center justify-between gap-2 rounded-full border px-2.5 transition-colors duration-200 backdrop-blur-2xl',
              scroll.isAtTop && !megaOpen
                ? 'border-[var(--border-subtle)] bg-[var(--bg-glass-subtle)] shadow-[var(--shadow-sm)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-glass)] shadow-[var(--shadow-elevated)]',
              isCollapsed ? 'w-auto' : 'w-full max-w-[980px]',
            )}
          >
            {/* Brand + Active Section Indicator with Progress Ring */}
            <div className="flex shrink-0 items-center gap-2 pl-1">
              <Link
                href="/"
                aria-label={`${siteName} — Home`}
                className="inline-flex h-9 items-center gap-2 rounded-full pr-1 text-sm font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap transition-colors hover:text-[var(--accent-teal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full accent-gradient-bg text-xs font-bold text-[var(--text-on-accent)]">
                  {initialLetter}
                </span>
                <span className={cn(isCollapsed ? 'hidden lg:inline' : 'hidden xl:inline')}>
                  {siteName}
                </span>
              </Link>

              {activeItem ? (
                <div className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 py-1 pl-1.5 pr-2.5 text-xs font-medium text-[var(--text-secondary)]">
                  {config.showProgressRing ? (
                    <ScrollProgressRing progress={scroll.progress} size={18} strokeWidth={2.2} />
                  ) : null}
                  <span className="max-w-[120px] truncate text-[var(--text-primary)]">
                    {activeItem.label}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Priority+ Inline Links (collapsed away cleanly on scroll down) */}
            {!isCollapsed ? (
              <nav
                aria-label="Primary"
                ref={containerRef}
                className="flex min-w-0 flex-1 items-center justify-center gap-1"
              >
                <PriorityLinks
                  allItems={visibleItems}
                  primaryItems={primaryItems}
                  activeKey={activeKey}
                  isHome={isHome}
                  reducedMotion={reducedMotion}
                  layoutId="island-active-pill"
                  measureRef={measureRef}
                  onNavigateItem={handleNavigateItem}
                />
                <MoreMenu
                  items={overflowItems}
                  activeKey={activeKey}
                  isHome={isHome}
                  reducedMotion={reducedMotion}
                  onNavigateItem={handleNavigateItem}
                />
              </nav>
            ) : null}

            {/* Right Utility & CTA Cluster */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMegaOpen((prev) => !prev)}
                aria-expanded={megaOpen}
                aria-controls="nav-mega-menu"
                aria-label="Toggle all sections menu"
                className={cn(
                  'inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
                  megaOpen
                    ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-teal)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
                )}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>

              {!isCollapsed && config.showCommandPalette ? (
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Search portfolio (Ctrl+K)"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <kbd className="hidden text-[10px] font-semibold text-[var(--text-muted)] lg:inline">
                    ⌘K
                  </kbd>
                </button>
              ) : null}

              {!isCollapsed ? <ThemeToggle /> : null}

              <a
                href={ctaHref}
                onClick={handleCtaClick}
                aria-label={config.ctaLabel}
                className={cn(
                  'inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full accent-gradient-bg text-xs font-semibold text-[var(--text-on-accent)] whitespace-nowrap transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
                  isCollapsed ? 'w-9 px-0' : 'px-3.5',
                )}
              >
                {isCollapsed ? (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <>
                    <span>{config.ctaLabel}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                )}
              </a>
            </div>
          </motion.header>

          {/* MegaMenu Panel anchored beneath the floating island */}
          <div className="pointer-events-auto w-full">
            <MegaMenu
              open={megaOpen}
              items={visibleItems}
              activeKey={activeKey}
              isHome={isHome}
              showCommandPalette={config.showCommandPalette}
              reducedMotion={reducedMotion}
              triggerRef={menuTriggerRef}
              onClose={() => setMegaOpen(false)}
              onNavigateItem={handleNavigateItem}
              onOpenChatbot={handleOpenChatbot}
              onOpenCommandPalette={() => setCommandOpen(true)}
            />
          </div>
        </div>
      )}

      {/* Mobile Slim Top Bar (< 768px): logo + current section label + theme toggle (no hamburger) */}
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between gap-2 px-3.5 transition-colors duration-200 md:hidden',
          scroll.isAtTop
            ? 'bg-transparent'
            : 'border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl',
        )}
      >
        <Link
          href="/"
          className="inline-flex min-h-[44px] min-w-0 items-center gap-2 text-sm font-bold tracking-tight text-[var(--text-primary)]"
        >
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full accent-gradient-bg text-xs font-bold text-[var(--text-on-accent)]">
            {initialLetter}
          </span>
          <span className="truncate">{siteName}</span>
        </Link>

        {activeItem ? (
          <span className="inline-flex max-w-[130px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
            {config.showProgressRing ? (
              <ScrollProgressRing progress={scroll.progress} size={14} strokeWidth={2} />
            ) : null}
            <span className="truncate">{activeItem.label}</span>
          </span>
        ) : null}

        <div className="shrink-0">
          <ThemeToggle />
        </div>
      </header>

      {/* Mobile Fixed Bottom Dock & Swipeable Sheet (< 768px) */}
      <MobileDock
        items={dockItems}
        activeKey={activeKey}
        isHome={isHome}
        hidden={hideMobileDock}
        sheetOpen={sheetOpen}
        reducedMotion={reducedMotion}
        onNavigateItem={handleNavigateItem}
        onOpenSheet={() => setSheetOpen(true)}
      />

      <MobileSheet
        open={sheetOpen}
        items={visibleItems}
        activeKey={activeKey}
        isHome={isHome}
        showCommandPalette={config.showCommandPalette}
        reducedMotion={reducedMotion}
        onClose={() => setSheetOpen(false)}
        onNavigateItem={handleNavigateItem}
        onOpenChatbot={handleOpenChatbot}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      {/* Right-Edge Dot Rail (>= 1280px, hidden when MegaMenu open) */}
      {config.showDotRail ? (
        <DotRail
          items={visibleItems}
          activeKey={activeKey}
          isHome={isHome}
          hidden={megaOpen || commandOpen}
          reducedMotion={reducedMotion}
          onNavigateItem={handleNavigateItem}
        />
      ) : null}

      {/* Lazy-Loaded Command Palette Modal */}
      {config.showCommandPalette && commandOpen ? (
        <CommandPalette
          open={commandOpen}
          items={visibleItems}
          isHome={isHome}
          reducedMotion={reducedMotion}
          onClose={() => setCommandOpen(false)}
          onNavigateItem={handleNavigateItem}
          onOpenChatbot={handleOpenChatbot}
        />
      ) : null}
    </>
  );
}
