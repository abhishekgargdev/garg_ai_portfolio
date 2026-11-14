'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Select,
  useToast,
} from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { buildMailboxAuthHeaders } from '@/lib/mailboxes/google-client-auth';
import { cn, formatRelativeTime } from '@/lib/utils';
import type {
  CleanupRuleRecord,
  CleanupRunRecord,
  MailboxAccountRecord,
} from '@/types/mailboxes';
import { CleanupLogsSkeleton } from './mailboxes-skeleton';

export interface CleanupLogsTabProps {
  accounts: MailboxAccountRecord[];
  rules: CleanupRuleRecord[];
  refreshKey: number;
}

export function CleanupLogsTab({ accounts, rules, refreshKey }: CleanupLogsTabProps) {
  const { toast } = useToast();
  const [accountFilter, setAccountFilter] = useState('');
  const [ruleFilter, setRuleFilter] = useState('');
  const [dryRunFilter, setDryRunFilter] = useState<'all' | 'true' | 'false'>('all');
  const [errorsOnly, setErrorsOnly] = useState(false);

  const [runs, setRuns] = useState<CleanupRunRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<CleanupRunRecord | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);

  const fetchRuns = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (accountFilter) params.set('accountId', accountFilter);
      if (ruleFilter) params.set('ruleId', ruleFilter);
      if (dryRunFilter !== 'all') params.set('dryRun', dryRunFilter);
      if (errorsOnly) params.set('hasErrors', 'true');

      const res = await http.get<{ items: CleanupRunRecord[] }>(
        `${API_ROUTES.ADMIN_MAILBOX_RUNS}?${params.toString()}`,
      );
      setRuns(res.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch cleanup run logs.');
    } finally {
      setIsLoading(false);
    }
  }, [accountFilter, ruleFilter, dryRunFilter, errorsOnly]);

  useEffect(() => {
    void fetchRuns();
  }, [fetchRuns, refreshKey]);

  const isUndoable = (run: CleanupRunRecord): boolean => {
    if (run.dryRun || run.action !== 'trash' || run.undoneAt) return false;
    if (run.trashedMessageIds.length === 0) return false;
    if (run.undoAvailableUntil && Date.parse(run.undoAvailableUntil) < Date.now()) return false;
    return true;
  };

  const latestUndoableRun = runs.find(isUndoable) ?? null;

  const handleConfirmUndo = async () => {
    if (!undoTarget) return;
    setIsUndoing(true);
    try {
      const res = await http.post<{ run: CleanupRunRecord; restoredCount: number }>(
        API_ROUTES.ADMIN_MAILBOX_RUN_UNDO(undoTarget.id),
        {},
        { headers: buildMailboxAuthHeaders() },
      );
      toast({
        title: `Restored ${res.data.restoredCount} email(s)`,
        description: `Messages trashed by "${undoTarget.ruleName}" have been moved back out of Trash.`,
        variant: 'success',
      });
      setUndoTarget(null);
      await fetchRuns();
    } catch (err) {
      toast({
        title: 'Undo failed',
        description: err instanceof Error ? err.message : 'Unable to restore trashed messages.',
        variant: 'error',
      });
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter logs by account"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="w-auto min-w-[180px]"
              options={[
                { value: '', label: 'All accounts' },
                ...accounts.map((a) => ({ value: a.id, label: a.email })),
              ]}
            />
            <Select
              aria-label="Filter logs by rule"
              value={ruleFilter}
              onChange={(e) => setRuleFilter(e.target.value)}
              className="w-auto min-w-[180px]"
              options={[
                { value: '', label: 'All rules' },
                ...rules.map((r) => ({ value: r.id, label: r.name })),
              ]}
            />
            <Select
              aria-label="Filter logs by mode"
              value={dryRunFilter}
              onChange={(e) => setDryRunFilter(e.target.value as 'all' | 'true' | 'false')}
              className="w-auto min-w-[140px]"
              options={[
                { value: 'all', label: 'Dry-run & Live' },
                { value: 'false', label: 'Live runs only' },
                { value: 'true', label: 'Dry-runs only' },
              ]}
            />
            <button
              type="button"
              onClick={() => setErrorsOnly((v) => !v)}
              className={cn(
                'min-h-11 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors cursor-pointer',
                errorsOnly
                  ? 'border-[var(--status-danger)]/50 bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
              )}
            >
              Errors only
            </button>
          </div>

          <div className="flex items-center gap-2">
            {latestUndoableRun && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => setUndoTarget(latestUndoableRun)}
              >
                Undo last run ({latestUndoableRun.trashedMessageIds.length})
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              isLoading={isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void fetchRuns()}
            >
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <CleanupLogsSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load cleanup logs"
          description={error}
          onRetry={() => void fetchRuns()}
        />
      ) : runs.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No cleanup runs recorded yet"
          description="Test or run a cleanup rule (or wait for the scheduled cron) to inspect matched counts, duration, and 30-day undo controls here."
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {runs.map((run) => {
            const canUndo = isUndoable(run);
            return (
              <div
                key={run.id}
                className="flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {run.ruleName}
                    </span>
                    <Badge variant="neutral">
                      {run.accountEmail}
                    </Badge>
                    {run.dryRun ? (
                      <Badge variant="warning">
                        {run.forcedFirstRunDryRun ? 'Forced Dry-Run' : 'Dry-Run'}
                      </Badge>
                    ) : (
                      <Badge variant={run.action === 'delete' ? 'danger' : 'accent'}>
                        Live ({run.action})
                      </Badge>
                    )}
                    {run.undoneAt && (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        Undone {formatRelativeTime(run.undoneAt)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>{formatRelativeTime(run.startedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-numerals">{run.durationMs}ms</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-numerals">Matched: {run.matched}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-numerals">Trashed: {run.trashed}</span>
                    {run.deleted > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-numerals text-[var(--status-danger)]">
                          Deleted: {run.deleted}
                        </span>
                      </>
                    )}
                  </div>
                  {run.errors.length > 0 && (
                    <div className="mt-1.5 flex items-start gap-1.5 text-xs text-[var(--status-danger)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{run.errors.join(' | ')}</span>
                    </div>
                  )}
                </div>

                {canUndo && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => setUndoTarget(run)}
                  >
                    Undo ({run.trashedMessageIds.length})
                  </Button>
                )}
              </div>
            );
          })}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        onConfirm={handleConfirmUndo}
        isLoading={isUndoing}
        title="Restore trashed emails from this run?"
        description={
          undoTarget
            ? `Restore ${undoTarget.trashedMessageIds.length} message(s) trashed by "${undoTarget.ruleName}" on ${undoTarget.accountEmail} back out of Gmail Trash?`
            : ''
        }
        confirmLabel={`Restore ${undoTarget?.trashedMessageIds.length ?? 0} message(s)`}
        variant="primary"
      />
    </div>
  );
}
