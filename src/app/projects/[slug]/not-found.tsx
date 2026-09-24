import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';

export default function ProjectNotFound() {
  return (
    <main className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-teal)]">
        404 · Project Not Found
      </p>
      <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
        This project case study could not be found.
      </h1>
      <p className="max-w-md text-sm text-[var(--text-secondary)]">
        It may have been archived or moved. Browse all published engineering projects below.
      </p>
      <Link
        href={PUBLIC_ROUTES.PROJECTS}
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-5 text-sm font-semibold text-[var(--text-on-accent)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Browse All Projects</span>
      </Link>
    </main>
  );
}
