'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { AnimatedBackground } from '@/components/background';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { SecurityEmblemSvg } from './security-emblem-svg';

/**
 * Desktop-only left split panel for /admin/login featuring an intensified
 * AnimatedBackground, rotating security emblem, and brand positioning copy.
 */
export function LoginBrandPanel() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <aside
      aria-label="Portfolio administration workspace"
      className="relative hidden min-h-screen overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] lg:flex lg:w-1/2 lg:flex-col lg:justify-between xl:w-[52%]"
    >
      <AnimatedBackground variant="intense" containerMode="absolute" />

      {/* Subtle edge vignette to ground foreground typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--bg-canvas)]/45 via-transparent to-[var(--bg-canvas)]/70"
      />

      {/* Top brand wordmark */}
      <div className="relative z-10 flex items-center justify-between px-10 pt-10 xl:px-14">
        <Link
          href={PUBLIC_ROUTES.HOME}
          className="group inline-flex items-center gap-3 rounded-[var(--radius-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-accent-gradient text-sm font-bold tracking-tight text-[var(--text-inverse)] shadow-[var(--shadow-sm)] transition-transform duration-200 group-hover:scale-105">
            AG
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Abhishek Garg
            </span>
            <span className="text-xs text-[var(--text-muted)]">Portfolio Studio</span>
          </div>
        </Link>
      </div>

      {/* Center security emblem & concise copy */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex max-w-md flex-col items-center px-10 text-center"
      >
        <SecurityEmblemSvg />

        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-[var(--text-primary)] xl:text-3xl">
          Command Center for{' '}
          <span className="text-accent-gradient">abhishekgarg.dev</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          Private single-administrator workspace for publishing projects, articles,
          career milestones, and site configuration.
        </p>
      </motion.div>

      {/* Quiet footer note */}
      <div className="relative z-10 flex items-center justify-between px-10 pb-10 text-xs text-[var(--text-muted)] xl:px-14">
        <span>Encrypted HTTP-only sessions</span>
        <span>Audit-logged access</span>
      </div>
    </aside>
  );
}
