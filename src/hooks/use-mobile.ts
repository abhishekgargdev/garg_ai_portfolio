'use client';

import { useCallback, useSyncExternalStore } from 'react';

export function useMobile(breakpointPx = 768): boolean {
  const subscribe = useCallback(
    (callback: () => void) => {
      const query = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
      query.addEventListener('change', callback);
      return () => query.removeEventListener('change', callback);
    },
    [breakpointPx],
  );

  const getSnapshot = useCallback(
    () => window.matchMedia(`(max-width: ${breakpointPx - 1}px)`).matches,
    [breakpointPx],
  );

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
