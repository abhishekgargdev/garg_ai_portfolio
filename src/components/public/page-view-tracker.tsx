'use client';

import { usePageView } from '@/hooks/use-page-view';

/**
 * Thin client mount for privacy-first page-view tracking across public routes.
 */
export function PageViewTracker() {
  usePageView();
  return null;
}
