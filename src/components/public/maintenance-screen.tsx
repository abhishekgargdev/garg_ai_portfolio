import Link from 'next/link';
import { Mail, ShieldCheck, Wrench } from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';

interface MaintenanceScreenProps {
  siteName: string;
  message: string;
  contactEmail?: string;
}

export function MaintenanceScreen({
  siteName,
  message,
  contactEmail,
}: MaintenanceScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-16 text-[var(--text-primary)]">
      <div className="w-full max-w-lg rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 p-8 text-center shadow-2xl backdrop-blur-md">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-accent)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]">
          <Wrench className="h-7 w-7" />
        </div>
        <p className="text-xs font-semibold tracking-widest uppercase text-[var(--accent-teal)]">
          Scheduled Maintenance
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          {siteName} is upgrading
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {message}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {contactEmail ? (
            <a
              href={`mailto:${contactEmail}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14]"
            >
              <Mail className="h-4 w-4" />
              <span>Email {contactEmail}</span>
            </a>
          ) : null}
          <Link
            href={ADMIN_ROUTES.DASHBOARD}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
          >
            <ShieldCheck className="h-4 w-4 text-[var(--accent-teal)]" />
            <span>Admin Console</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
