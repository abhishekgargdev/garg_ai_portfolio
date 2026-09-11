'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ADMIN_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { Button, ThemeToggle } from '@/components/ui';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] surface-glass-strong">
      <div className="container-page flex h-16 items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <Link
          href={PUBLIC_ROUTES.HOME}
          className="text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          Abhishek Garg
        </Link>

        {/* Zone 2: Concise single-line text links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
        >
          <a
            href="#architecture"
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Architecture
          </a>
          <a
            href="#design-system"
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Design System
          </a>
          <a
            href="#section-engine"
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Section Engine
          </a>
          <Link
            href={ADMIN_ROUTES.DASHBOARD}
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Admin Console
          </Link>
        </nav>

        {/* Zone 3: Theme switcher + 1 primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <Link href={ADMIN_ROUTES.DASHBOARD} className="shrink-0">
            <Button size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
              Open Admin
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
