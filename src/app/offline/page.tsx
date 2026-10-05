import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff, Home, Mail, FolderKanban, BookOpen } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Offline — Abhishek Garg',
  description: 'You are currently offline. Recently visited portfolio pages remain accessible.',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="w-full rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-elevated)] sm:p-10">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]">
          <WifiOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-teal)]">
          Offline Mode
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          You&apos;re currently offline
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          Pages you visited recently are cached on this device and remain readable. Any contact
          inquiries submitted offline are queued locally and delivered automatically once your
          connection returns.
        </p>

        <div className="mt-7 grid gap-2.5 sm:grid-cols-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent-teal)] px-4 text-xs font-semibold text-[var(--text-on-accent)] transition-opacity hover:opacity-90"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)]"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>Queue a Contact Message</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
            <span>Cached Projects</span>
          </Link>
          <Link
            href="/articles"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Cached Articles</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
