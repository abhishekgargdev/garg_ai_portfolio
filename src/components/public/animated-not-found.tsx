'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * Animated 404 experience that honors prefers-reduced-motion and maintains 44px touch targets.
 */
export function AnimatedNotFound() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--bg-canvas)] px-4 py-12 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : {
                  scale: [1, 1.08, 1],
                  opacity: [0.16, 0.28, 0.16],
                }
          }
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="h-72 w-72 rounded-full blur-3xl sm:h-96 sm:w-96"
          style={{
            background: 'radial-gradient(circle, var(--accent-from) 0%, transparent 70%)',
          }}
        />
      </div>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex w-full max-w-md flex-col items-center rounded-[var(--radius-lg)] surface-glass p-6 sm:p-8"
      >
        <motion.div
          animate={reducedMotion ? undefined : { rotate: [0, 12, -10, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]"
        >
          <Compass className="h-6 w-6" aria-hidden="true" />
        </motion.div>

        <p className="font-mono text-5xl font-bold tracking-tight accent-gradient-text sm:text-6xl tabular-numerals">
          404
        </p>
        <h1 className="mt-2 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          The route you requested does not exist, has moved, or is no longer published.
        </p>

        <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
          <Link
            href={PUBLIC_ROUTES.HOME}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-5 py-2.5 text-sm font-semibold text-[#050a14] transition-opacity hover:opacity-95"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Portfolio</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>View Projects</span>
          </Link>
        </div>
      </motion.div>
    </main>
  );
}
