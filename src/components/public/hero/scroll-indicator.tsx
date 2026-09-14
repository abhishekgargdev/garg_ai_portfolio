'use client';

import { useReducedMotion } from '@/hooks/use-reduced-motion';

interface ScrollIndicatorProps {
  targetSectionId?: string;
}

/**
 * Minimal mouse-scroll indicator anchored at the bottom of the hero viewport.
 */
export function ScrollIndicator({ targetSectionId }: ScrollIndicatorProps) {
  const reducedMotion = useReducedMotion();

  const handleClick = () => {
    if (targetSectionId) {
      const target = document.getElementById(targetSectionId);
      if (target) {
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollBy({
      top: Math.round(window.innerHeight * 0.8),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="flex justify-center pt-10 lg:pt-14">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Scroll down to explore portfolio"
        className="group inline-flex min-h-[44px] flex-col items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-[var(--text-muted)] hover:text-[var(--accent-solid)] transition-colors cursor-pointer"
      >
        <span className="flex h-9 w-5 items-start justify-center rounded-full border-2 border-[var(--border-strong)] p-1 group-hover:border-[var(--accent-solid)] transition-colors">
          <span
            aria-hidden="true"
            className="ag-scroll-wheel block h-2 w-1 rounded-full bg-[var(--accent-solid)]"
          />
        </span>
        <span>Scroll</span>
      </button>
    </div>
  );
}
