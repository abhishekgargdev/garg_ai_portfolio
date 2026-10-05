'use client';

import { useEffect, useState } from 'react';

export interface OnlineStatusState {
  isOnline: boolean;
  wasOffline: boolean;
}

/**
 * Tracks browser online/offline transitions cleanly without SSR hydration mismatch.
 */
export function useOnlineStatus(): OnlineStatusState {
  const [isOnline, setIsOnline] = useState(true);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setWasOffline(true);
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, wasOffline };
}
