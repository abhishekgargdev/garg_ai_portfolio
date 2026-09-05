'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Top hairline progress bar triggered on App Router route changes.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setProgress(35);
    const t1 = setTimeout(() => setProgress(80), 90);
    const t2 = setTimeout(() => setProgress(100), 210);
    const t3 = setTimeout(() => setProgress(0), 380);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [pathname]);

  if (progress === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[95] h-0.5 w-full bg-transparent"
    >
      <div
        className="h-full accent-gradient-bg transition-all duration-150"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
