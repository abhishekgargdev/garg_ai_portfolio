'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePriorityOverflow } from '@/lib/navigation/filter';
import type { ResolvedNavItem } from '@/types/navigation';

interface UsePriorityNavOptions {
  maxPrimaryItems: number;
  moreButtonWidth?: number;
  gapPx?: number;
}

interface UsePriorityNavResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  measureRef: React.RefObject<HTMLDivElement | null>;
  primaryItems: ResolvedNavItem[];
  overflowItems: ResolvedNavItem[];
  isMeasured: boolean;
}

/**
 * Measures the available inline nav width with ResizeObserver + font-load events and splits
 * priority-ordered links into primary (visible inline) and overflow (`More` menu) so links
 * never wrap or cause horizontal overflow.
 */
export function usePriorityNav(
  items: readonly ResolvedNavItem[],
  options: UsePriorityNavOptions,
): UsePriorityNavResult {
  const { maxPrimaryItems, moreButtonWidth = 82, gapPx = 4 } = options;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);

  const [availableWidth, setAvailableWidth] = useState<number>(0);
  const [itemWidths, setItemWidths] = useState<Record<string, number>>({});
  const [isMeasured, setIsMeasured] = useState(false);

  const itemsSignature = useMemo(
    () => items.map((i) => `${i.key}:${i.label}:${i.priority}`).join('|'),
    [items],
  );

  const measureAll = useCallback(() => {
    const container = containerRef.current;
    const measureHost = measureRef.current;
    if (!container) return;

    const nextWidth = Math.floor(container.getBoundingClientRect().width);
    setAvailableWidth((prev) => (prev === nextWidth ? prev : nextWidth));

    if (measureHost) {
      const nextWidths: Record<string, number> = {};
      const nodes = measureHost.querySelectorAll<HTMLElement>('[data-nav-measure-key]');
      nodes.forEach((node) => {
        const key = node.dataset.navMeasureKey;
        if (!key) return;
        nextWidths[key] = Math.ceil(node.getBoundingClientRect().width);
      });

      setItemWidths((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(nextWidths);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k] === nextWidths[k])
        ) {
          return prev;
        }
        return nextWidths;
      });
    }

    setIsMeasured(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;

    const rafId = window.requestAnimationFrame(measureAll);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        measureAll();
      });
      observer.observe(container);
    }

    let cancelled = false;
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureAll();
      });
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [measureAll, itemsSignature]);

  const { primary, overflow } = useMemo(() => {
    if (!isMeasured || availableWidth <= 0) {
      // Safe deterministic SSR / pre-measurement slice capped at 3 to avoid initial overflow/wrapping
      const safeCap = Math.min(3, maxPrimaryItems, items.length);
      return {
        primary: items.slice(0, safeCap),
        overflow: items.slice(safeCap),
      };
    }

    return computePriorityOverflow(items, itemWidths, availableWidth, {
      maxPrimaryItems,
      moreButtonWidth,
      gapPx,
    });
  }, [isMeasured, availableWidth, items, itemWidths, maxPrimaryItems, moreButtonWidth, gapPx]);

  return {
    containerRef,
    measureRef,
    primaryItems: primary,
    overflowItems: overflow,
    isMeasured,
  };
}
