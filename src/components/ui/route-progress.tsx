'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getActiveApiCount, subscribeApiActivity } from '@/lib/http';

/**
 * Dynamic Page & API Loader bar anchored at the top of the viewport.
 * Tracks both App Router route changes and active in-flight HTTP / useApi requests.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [apiBusy, setApiBusy] = useState(() => getActiveApiCount() > 0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setApiBusy(getActiveApiCount() > 0);
    return subscribeApiActivity((count) => {
      setApiBusy(count > 0);
    });
  }, []);

  useEffect(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    setProgress(35);
    const t1 = setTimeout(() => setProgress((prev) => (prev > 0 ? Math.max(prev, 72) : prev)), 90);
    const t2 = setTimeout(() => {
      if (getActiveApiCount() === 0) {
        setProgress(100);
        hideTimerRef.current = setTimeout(() => setProgress(0), 180);
      }
    }, 220);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pathname]);

  useEffect(() => {
    if (apiBusy) {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setProgress((prev) => (prev > 30 ? prev : 40));
      const trickle = setInterval(() => {
        setProgress((prev) => (prev < 88 ? Math.min(88, prev + 8) : prev));
      }, 240);
      return () => clearInterval(trickle);
    }

    setProgress((prev) => {
      if (prev === 0) return 0;
      hideTimerRef.current = setTimeout(() => setProgress(0), 200);
      return 100;
    });
  }, [apiBusy]);

  if (progress === 0) return null;

  return (
    <div
      role="progressbar"
      aria-label="Page and API loading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      className="pointer-events-none fixed top-0 left-0 z-[95] h-0.5 w-full bg-transparent"
    >
      <div
        className="h-full accent-gradient-bg transition-all duration-150"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
