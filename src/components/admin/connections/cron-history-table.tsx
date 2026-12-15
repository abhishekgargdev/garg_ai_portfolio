'use client';

import { Fragment, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Play,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, Select } from '@/components/ui';
import type { DailyCronBatchFilter } from '@/lib/validators/connections';
import type { CronRunHistoryItem } from '@/types/connections';
import { formatDurationMs, formatRelativePast } from './format-time';

export interface CronHistoryTableProps {
  runs: CronRunHistoryItem[];
  isRunningDaily: boolean;
  onRunDailyNow: (batch?: DailyCronBatchFilter) => Promise<void>;
}

function statusVariant(
  status: CronRunHistoryItem['status'],
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'success') return 'success';
  if (status === 'warning') return 'warning';
  if (status === 'idle') return 'neutral';
  return 'danger';
}

export function CronHistoryTable({
  runs,
  isRunningDaily,
  onRunDailyNow,
}: CronHistoryTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<DailyCronBatchFilter>('all');

  return (
    <Card variant="solid" padding="md" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Daily Cron &amp; Token Health History
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Last 30 batched and manual runs (48s Vercel budget with automatic Wave-1/Wave-2 batching &amp; cursor resume).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Select
            aria-label="Select cron batch"
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value as DailyCronBatchFilter)}
            className="w-auto min-w-[175px]"
            options={[
              { value: 'all', label: 'All Tasks (Batched)' },
              { value: 'batch-1', label: 'Batch 1: Core & Mailboxes' },
              { value: 'batch-2', label: 'Batch 2: LinkedIn & Ideas' },
              { value: 'batch-3', label: 'Batch 3: Weekly Backup' },
            ]}
          />
          <Button
            variant="primary"
            size="sm"
            className="min-h-11"
            isLoading={isRunningDaily}
            onClick={() => void onRunDailyNow(selectedBatch)}
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Run batch now
          </Button>
        </div>
      </div>

      {runs.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" />}
          title="No cron runs logged yet"
          description="Click 'Run daily job now' to execute token health verification and daily tasks immediately."
          action={
            <Button
              variant="primary"
              size="sm"
              className="min-h-11"
              isLoading={isRunningDaily}
              onClick={() => void onRunDailyNow()}
              leftIcon={<Play className="h-3.5 w-3.5" />}
            >
              Run daily job now
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[var(--text-muted)]">
                <th scope="col" className="w-10 px-3 py-3 font-medium">
                  <span className="sr-only">Expand</span>
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Time
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Job
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Duration
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Task Summary
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {runs.map((run) => {
                const isExpanded = expandedId === run.id;
                const hasDetails = run.tasks.length > 0 || Boolean(run.lastError);
                return (
                  <Fragment key={run.id}>
                    <tr className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="px-2 py-2.5">
                        {hasDetails && (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : run.id)}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Collapse run details' : 'Expand run details'}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[var(--text-primary)]">
                        <div className="font-medium">{formatRelativePast(run.ranAt)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {new Date(run.ranAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                        {run.jobName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge variant={statusVariant(run.status)}>
                          {run.status === 'success' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertCircle className="h-3 w-3" />
                          )}
                          <span className="capitalize">{run.status}</span>
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                        {formatDurationMs(run.durationMs)}
                      </td>
                      <td className="max-w-md px-3 py-2.5 text-[var(--text-secondary)]">
                        <p className="line-clamp-2 break-words">{run.summary}</p>
                        {run.errorCount > 0 && (
                          <span className="mt-1 inline-block text-[11px] font-medium text-[var(--status-danger)]">
                            {run.errorCount} error{run.errorCount === 1 ? '' : 's'}
                          </span>
                        )}
                      </td>
                    </tr>
                    {isExpanded && hasDetails && (
                      <tr className="bg-[var(--bg-elevated)]/30">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="space-y-2.5">
                            {run.tasks.map((task, idx) => (
                              <div
                                key={`${run.id}-${task.name}-${idx}`}
                                className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                                      {task.name}
                                    </span>
                                    <Badge variant={statusVariant(task.status)}>
                                      {task.status}
                                    </Badge>
                                  </div>
                                  <span className="text-[11px] text-[var(--text-muted)]">
                                    {formatDurationMs(task.durationMs)}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                  {task.summary}
                                </p>
                                {task.errors.length > 0 && (
                                  <ul className="mt-2 space-y-1 rounded-[var(--radius-sm)] bg-[var(--status-danger-bg)] p-2 text-[11px] text-[var(--status-danger)]">
                                    {task.errors.map((errLine, errIdx) => (
                                      <li key={errIdx} className="break-words">
                                        • {errLine}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))}
                            {run.tasks.length === 0 && run.lastError && (
                              <div className="rounded-[var(--radius-sm)] bg-[var(--status-danger-bg)] p-2.5 text-xs text-[var(--status-danger)] break-words">
                                {run.lastError}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
