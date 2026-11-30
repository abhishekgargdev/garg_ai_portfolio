import Link from 'next/link';
import { ArrowRight, Inbox, Mail, ShieldAlert, Star } from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { queryRepository } from '@/repositories/query.repository';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const counts = await queryRepository.getCounts();

  const stats = [
    { label: 'Unread Queries', value: counts.new, icon: Inbox },
    { label: 'Open Conversations', value: counts.open, icon: Mail },
    { label: 'Starred', value: counts.starred, icon: Star },
    { label: 'Spam Filtered', value: counts.spam, icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Admin Overview
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage incoming portfolio queries, AI-assisted replies, and bundled EJS email templates.
          </p>
        </div>
        <Link
          href={ADMIN_ROUTES.QUERIES}
          className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14]"
        >
          <span>Open Queries Inbox</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{stat.label}</span>
                <Icon className="h-4 w-4 text-[var(--accent-teal)]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[var(--text-primary)] tabular-numerals">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
