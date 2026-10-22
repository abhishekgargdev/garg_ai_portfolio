'use client';

import Link from 'next/link';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks';
import { Badge, Card, CardSkeleton, ErrorState } from '@/components/ui';
import type { ChatCoverageResponse } from '@/types/chatbot';

export function ChatCoveragePanel() {
  const { data, error, isLoading, mutate } = useApi<ChatCoverageResponse>(
    API_ROUTES.ADMIN_CHATS_COVERAGE,
  );

  if (isLoading) return <CardSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Coverage helper unavailable"
        description={error?.message ?? 'Unable to audit portfolio sections.'}
        onRetry={() => void mutate()}
      />
    );
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Portfolio Knowledge Coverage
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Spot empty or thin portfolio sections before visitors hit unanswered gaps.
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-semibold tabular-nums text-[var(--accent-solid)]">
            {data.overallScore}%
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Overall readiness</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.sections.map((sec) => (
          <div
            key={sec.section}
            className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">{sec.label}</span>
                <Badge
                  variant={
                    sec.status === 'good'
                      ? 'success'
                      : sec.status === 'thin'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {sec.status}
                </Badge>
              </div>
              <div className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {sec.recordCount} published record{sec.recordCount === 1 ? '' : 's'}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {sec.recommendation}
              </p>
            </div>
            <Link
              href={sec.adminHref}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline"
            >
              <span>Manage section</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ))}
      </div>
    </Card>
  );
}
