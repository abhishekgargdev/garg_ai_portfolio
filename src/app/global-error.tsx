'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Root-level Next.js App Router error boundary catching fatal errors in the root layout.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" data-theme="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#050a14] px-4 py-8 text-[#f8fafc] antialiased">
        <main
          role="alert"
          className="w-full max-w-md rounded-xl border border-slate-400/20 bg-[#0b1221] p-6 text-center shadow-2xl"
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Unexpected application error</h1>
          <p className="mt-2 text-sm text-slate-300">
            We hit an unexpected issue rendering this view. Your data is safe — try reloading.
          </p>
          {error.digest && (
            <p className="mt-2 font-mono text-xs text-slate-400">Reference: {error.digest}</p>
          )}
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#14b8a6] to-[#0ea5e9] px-5 py-2.5 text-sm font-semibold text-[#050a14] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try Again
          </button>
        </main>
      </body>
    </html>
  );
}
