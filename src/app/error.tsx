'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Error digest is safe for client diagnostics without exposing internal stack traces.
    void error.digest;
  }, [error]);

  const safeMessage =
    error.digest
      ? `Something went wrong while loading this page. Reference: ${error.digest}`
      : 'Something went wrong while loading this page. Please try again.';

  return (
    <div
      role="alert"
      className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-8"
    >
      <div className="w-full max-w-md">
        <ErrorState title="Something went wrong" message={safeMessage} onRetry={reset} />
      </div>
    </div>
  );
}
