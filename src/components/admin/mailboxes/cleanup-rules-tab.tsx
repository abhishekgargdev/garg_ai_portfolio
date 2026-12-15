'use client';

import { useRef, useState } from 'react';
import {
  Clock,
  FlaskConical,
  MailMinus,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  Switch,
  useToast,
} from '@/components/ui';
import {
  MAILBOX_HARD_CAP_MAX,
  MAILBOX_PREVIEW_LIMIT,
} from '@/constants/mailboxes';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { buildMailboxAuthHeaders } from '@/lib/mailboxes/google-client-auth';
import { cn, formatRelativeTime } from '@/lib/utils';
import type {
  CleanupRuleRecord,
  CleanupRuleTestResult,
  CleanupRunRecord,
  MailboxAccountRecord,
  MailboxAutomationSettings,
} from '@/types/mailboxes';

export interface CleanupRulesTabProps {
  accounts: MailboxAccountRecord[];
  rules: CleanupRuleRecord[];
  settings: MailboxAutomationSettings;
  onRefreshOverview: () => Promise<void>;
  onOpenNewRule: () => void;
  onOpenSenderTrashRule: () => void;
  onEditRule: (rule: CleanupRuleRecord) => void;
}

export function CleanupRulesTab({
  accounts,
  rules,
  settings,
  onRefreshOverview,
  onOpenNewRule,
  onOpenSenderTrashRule,
  onEditRule,
}: CleanupRulesTabProps) {
  const { toast } = useToast();
  const [testingRuleId, setTestingRuleId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<CleanupRuleTestResult | null>(null);
  const [runTarget, setRunTarget] = useState<CleanupRuleRecord | null>(null);
  const [runAllOpen, setRunAllOpen] = useState(false);
  const [promoteDryRun, setPromoteDryRun] = useState(true);
  const [drainUntilEmpty, setDrainUntilEmpty] = useState(true);
  const [runningAll, setRunningAll] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const abortBatchRef = useRef(false);
  const [batchProgress, setBatchProgress] = useState<{
    pass: number;
    processedPairs: number;
    totalPairs: number;
    currentLabel: string;
    matched: number;
    trashed: number;
    deleted: number;
    dryRunMatches: number;
    errors: number;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CleanupRuleRecord | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const [hardCapDraft, setHardCapDraft] = useState(String(settings.hardCapPerRun));
  const [summaryEmailDraft, setSummaryEmailDraft] = useState(settings.summaryEmailTo);
  const [savingSettings, setSavingSettings] = useState(false);
  const [runningCron, setRunningCron] = useState(false);

  const activeRulesCount = rules.filter((r) => r.enabled).length;
  const activeDryRunCount = rules.filter((r) => r.enabled && (r.dryRun || !r.firstRunCompleted)).length;

  const patchSettings = async (patch: Partial<MailboxAutomationSettings>) => {
    setSavingSettings(true);
    try {
      await http.patch<MailboxAutomationSettings>(API_ROUTES.ADMIN_MAILBOX_SETTINGS, patch);
      toast({
        title: 'Automation settings updated',
        variant: 'success',
      });
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Could not update settings',
        description: err instanceof Error ? err.message : 'Update failed.',
        variant: 'error',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleRule = async (rule: CleanupRuleRecord, enabled: boolean) => {
    try {
      await http.patch<CleanupRuleRecord>(API_ROUTES.ADMIN_MAILBOX_RULE_ITEM(rule.id), {
        enabled,
      });
      toast({
        title: enabled ? `Enabled "${rule.name}"` : `Paused "${rule.name}"`,
        variant: 'success',
      });
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Rule update failed',
        description: err instanceof Error ? err.message : 'Could not update rule.',
        variant: 'error',
      });
    }
  };

  const handleToggleDryRun = async (rule: CleanupRuleRecord, dryRun: boolean) => {
    try {
      await http.patch<CleanupRuleRecord>(API_ROUTES.ADMIN_MAILBOX_RULE_ITEM(rule.id), {
        dryRun,
      });
      toast({
        title: dryRun ? `Switched "${rule.name}" to Dry-Run` : `Live Trash enabled for "${rule.name}"`,
        description: dryRun
          ? 'Scheduled runs will only log matches without trashing.'
          : 'Scheduled cron runs will now move matched emails to Trash.',
        variant: 'success',
      });
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Could not update rule mode',
        description: err instanceof Error ? err.message : 'Rule mode update failed.',
        variant: 'error',
      });
    }
  };

  const handleRunCleanupCronNow = async () => {
    setRunningCron(true);
    try {
      const res = await http.post<{
        status: string;
        durationMs: number;
        tasks: Array<{ name: string; summary: string; errors: string[] }>;
      }>(
        API_ROUTES.ADMIN_CONNECTIONS_RUN_DAILY,
        { task: 'mailbox-cleanup' },
        { timeoutMs: 45_000 },
      );
      const mbTask = res.data.tasks?.[0];
      toast({
        title: `Cleanup cron completed (${res.data.status})`,
        description: mbTask?.summary || `Finished in ${res.data.durationMs}ms.`,
        variant: mbTask?.errors?.length ? 'warning' : 'success',
      });
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Cleanup cron failed',
        description: err instanceof Error ? err.message : 'Unable to execute cleanup cron batch.',
        variant: 'error',
      });
    } finally {
      setRunningCron(false);
    }
  };

  const handleConfirmRunAll = async () => {
    setRunningAll(true);
    setStopRequested(false);
    abortBatchRef.current = false;

    const MAX_DRAIN_PASSES = drainUntilEmpty ? 10 : 1;
    let totalMatched = 0;
    let totalTrashed = 0;
    let totalDeleted = 0;
    let totalDryRun = 0;
    let totalErrors = 0;
    let passesDone = 0;
    const startedMs = Date.now();

    try {
      for (let pass = 1; pass <= MAX_DRAIN_PASSES; pass += 1) {
        if (abortBatchRef.current) break;

        let cursor: number | null = 0;
        let passMatched = 0;
        let passTrashed = 0;
        let passDeleted = 0;
        let totalPairs = 0;
        let passProcessed = 0;

        while (cursor !== null && !abortBatchRef.current) {
          const currentCursor: number = cursor;
          interface RunAllBatchResponse {
            totalPairs: number;
            cursor: number;
            nextCursor: number | null;
            hasMore: boolean;
            pairsProcessed: number;
            totalMatched: number;
            totalTrashed: number;
            totalDeleted: number;
            dryRunMatches: number;
            totalErrors: number;
            lastItem: { ruleName: string; accountEmail: string } | null;
          }
          const res = await http.post<RunAllBatchResponse>(
            API_ROUTES.ADMIN_MAILBOX_RULES_RUN_ALL,
            {
              cursor: currentCursor,
              batchSize: 1,
              timeBudgetMs: 6_500,
              promoteDryRun: pass === 1 ? promoteDryRun : false,
              skipAutoRefresh: true,
            },
            { headers: buildMailboxAuthHeaders(), timeoutMs: 30_000 },
          );

          const d: RunAllBatchResponse = res.data;
          totalPairs = d.totalPairs;
          passProcessed += d.pairsProcessed;
          passMatched += d.totalMatched;
          passTrashed += d.totalTrashed;
          passDeleted += d.totalDeleted;

          totalMatched += d.totalMatched;
          totalTrashed += d.totalTrashed;
          totalDeleted += d.totalDeleted;
          totalDryRun += d.dryRunMatches;
          totalErrors += d.totalErrors;

          setBatchProgress({
            pass,
            processedPairs: passProcessed,
            totalPairs: Math.max(1, totalPairs),
            currentLabel: d.lastItem
              ? `${d.lastItem.ruleName} · ${d.lastItem.accountEmail}`
              : 'Completed batch',
            matched: totalMatched,
            trashed: totalTrashed,
            deleted: totalDeleted,
            dryRunMatches: totalDryRun,
            errors: totalErrors,
          });

          if (!d.hasMore || d.nextCursor === null || d.pairsProcessed === 0) {
            cursor = null;
          } else {
            cursor = d.nextCursor;
          }
        }

        passesDone = pass;
        if (!drainUntilEmpty || (passTrashed === 0 && passDeleted === 0) || passMatched === 0) {
          break;
        }
      }

      if (totalTrashed > 0 || totalDeleted > 0) {
        await http
          .post(
            API_ROUTES.ADMIN_MAILBOX_ACCOUNTS_REFRESH,
            {},
            { headers: buildMailboxAuthHeaders(), timeoutMs: 45_000 },
          )
          .catch(() => undefined);
      }

      const elapsedSec = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
      toast({
        title: abortBatchRef.current
          ? `Stopped after ${passesDone} pass(es)`
          : `Batched cleanup finished (${passesDone} pass${passesDone === 1 ? '' : 'es'})`,
        description: `Matched ${totalMatched} · Trashed ${totalTrashed} · Deleted ${totalDeleted}${totalDryRun > 0 ? ` · Dry-run ${totalDryRun}` : ''}${totalErrors > 0 ? ` · Errors ${totalErrors}` : ''} in ${elapsedSec}s.`,
        variant: totalErrors > 0 ? 'warning' : 'success',
      });

      setRunAllOpen(false);
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Batched cleanup interrupted',
        description:
          err instanceof Error
            ? `${err.message} (Trashed so far: ${totalTrashed})`
            : 'Unable to complete batched cleanup.',
        variant: 'error',
      });
    } finally {
      setRunningAll(false);
      setStopRequested(false);
      setBatchProgress(null);
    }
  };

  const handleTestRule = async (rule: CleanupRuleRecord) => {
    setTestingRuleId(rule.id);
    try {
      const res = await http.post<CleanupRuleTestResult>(
        API_ROUTES.ADMIN_MAILBOX_RULE_TEST(rule.id),
        {},
        { headers: buildMailboxAuthHeaders(), timeoutMs: 45_000 },
      );
      setTestResult(res.data);
    } catch (err) {
      toast({
        title: 'Rule preview failed',
        description: err instanceof Error ? err.message : 'Could not test cleanup rule.',
        variant: 'error',
      });
    } finally {
      setTestingRuleId(null);
    }
  };

  const handleConfirmRun = async () => {
    if (!runTarget) return;
    setIsMutating(true);
    try {
      const res = await http.post<{ runs: CleanupRunRecord[] }>(
        API_ROUTES.ADMIN_MAILBOX_RULE_RUN(runTarget.id),
        {},
        { headers: buildMailboxAuthHeaders(), timeoutMs: 45_000 },
      );
      const runs = res.data.runs;
      const matched = runs.reduce((acc, r) => acc + r.matched, 0);
      const trashed = runs.reduce((acc, r) => acc + r.trashed, 0);
      const deleted = runs.reduce((acc, r) => acc + r.deleted, 0);
      const anyDry = runs.some((r) => r.dryRun);
      toast({
        title: anyDry ? 'Dry-run completed safely' : 'Cleanup rule executed',
        description: anyDry
          ? `Matched ${matched} message(s). No messages were modified.`
          : `Matched ${matched}, trashed ${trashed}, permanently deleted ${deleted}.`,
        variant: 'success',
      });
      setRunTarget(null);
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Rule execution failed',
        description: err instanceof Error ? err.message : 'Unable to execute cleanup rule.',
        variant: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsMutating(true);
    try {
      await http.delete(API_ROUTES.ADMIN_MAILBOX_RULE_ITEM(deleteTarget.id));
      toast({
        title: `Deleted "${deleteTarget.name}"`,
        variant: 'success',
      });
      setDeleteTarget(null);
      await onRefreshOverview();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete rule.',
        variant: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        className={cn(
          'space-y-4',
          settings.killSwitch
            ? 'border-[var(--status-danger)]/50 bg-[var(--status-danger-bg)]/40'
            : 'border-[var(--border-subtle)]',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)]',
                settings.killSwitch
                  ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
                  : 'bg-[var(--accent-soft)] text-[var(--accent-solid)]',
              )}
            >
              {settings.killSwitch ? (
                <ShieldOff className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Global Safety Rails & Kill Switch
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {settings.killSwitch
                  ? 'KILL SWITCH ACTIVE: All manual and scheduled cleanup executions are halted immediately.'
                  : 'Allow-list always wins, starred & important messages are excluded by default, and every new rule is forced to dry-run first.'}
              </p>
            </div>
          </div>

          <Switch
            id="mailbox-kill-switch"
            checked={settings.killSwitch}
            disabled={savingSettings}
            onChange={(checked) => void patchSettings({ killSwitch: checked })}
            label={settings.killSwitch ? 'Kill Switch ON' : 'Kill Switch OFF'}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-3">
            <FormField label={`Global hard cap / run (max ${MAILBOX_HARD_CAP_MAX})`} htmlFor="global-hard-cap">
              <Input
                id="global-hard-cap"
                type="number"
                min={1}
                max={MAILBOX_HARD_CAP_MAX}
                value={hardCapDraft}
                onChange={(e) => setHardCapDraft(e.target.value)}
              />
            </FormField>
          </div>
          <div className="md:col-span-4">
            <FormField label="Summary email recipient" htmlFor="summary-email-to">
              <Input
                id="summary-email-to"
                type="email"
                value={summaryEmailDraft}
                onChange={(e) => setSummaryEmailDraft(e.target.value)}
                placeholder="Defaults to ADMIN_EMAIL"
              />
            </FormField>
          </div>
          <div className="md:col-span-3 pb-1.5">
            <Switch
              id="send-summary-email"
              checked={settings.sendSummaryEmail}
              disabled={savingSettings}
              onChange={(checked) => void patchSettings({ sendSummaryEmail: checked })}
              label="Email cron report"
            />
          </div>
          <div className="md:col-span-2">
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              isLoading={savingSettings}
              onClick={() =>
                void patchSettings({
                  hardCapPerRun: Math.max(
                    1,
                    Math.min(MAILBOX_HARD_CAP_MAX, Number(hardCapDraft) || 100),
                  ),
                  summaryEmailTo: summaryEmailDraft.trim(),
                })
              }
            >
              Save Caps
            </Button>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Cleanup Rules ({rules.length})
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Test any rule to preview up to {MAILBOX_PREVIEW_LIMIT} matched emails before executing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            isLoading={runningAll}
            disabled={settings.killSwitch || activeRulesCount === 0}
            leftIcon={<Zap className="h-3.5 w-3.5" />}
            onClick={() => setRunAllOpen(true)}
          >
            Run All Rules Now ({activeRulesCount})
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={runningCron}
            disabled={settings.killSwitch || rules.length === 0}
            leftIcon={<Play className="h-3.5 w-3.5" />}
            onClick={() => void handleRunCleanupCronNow()}
          >
            Run Cron Batch
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<MailMinus className="h-3.5 w-3.5" />}
            onClick={onOpenSenderTrashRule}
          >
            Trash by Sender
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={onOpenNewRule}
          >
            New Rule
          </Button>
        </div>
      </div>

      {activeDryRunCount > 0 && (
        <div className="rounded-[var(--radius-md)] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-3 text-xs text-[var(--text-primary)]">
          <strong>{activeDryRunCount}</strong> active cleanup{' '}
          {activeDryRunCount === 1 ? 'rule is' : 'rules are'} still set to{' '}
          <strong>Dry-Run Mode</strong>. Scheduled cron runs will log matches without moving emails
          to Trash until you click <strong>Enable Live Trash</strong> on a rule.
        </div>
      )}

      {rules.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title="No cleanup rules configured"
          description="Create a rule from one of the 4 built-in presets or from any sender in your Unified Inbox."
          action={
            <Button variant="primary" size="sm" onClick={onOpenNewRule}>
              Create First Rule
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const willForceDryRun = !rule.firstRunCompleted || rule.dryRun;
            return (
              <Card key={rule.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                        {rule.name}
                      </h4>
                      <Badge variant={rule.action === 'delete' ? 'danger' : 'accent'}>
                        {rule.action === 'delete' ? 'Permanent Delete' : 'Trash (30d Undo)'}
                      </Badge>
                      {willForceDryRun && (
                        <Badge variant="warning">
                          {!rule.firstRunCompleted ? 'First run: Forced Dry-Run' : 'Dry-Run Mode'}
                        </Badge>
                      )}
                      {rule.enabled && rule.dryRun && (
                        <button
                          type="button"
                          onClick={() => void handleToggleDryRun(rule, false)}
                          className="rounded-full border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-solid)] hover:brightness-110 cursor-pointer"
                        >
                          Enable Live Trash
                        </button>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {rule.plainSummary}
                    </p>
                  </div>
                  <Switch
                    checked={rule.enabled}
                    onChange={(checked) => void handleToggleRule(rule, checked)}
                    label={rule.enabled ? 'Active' : 'Paused'}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>
                      Scope:{' '}
                      {rule.allAccounts
                        ? `All accounts (${accounts.length})`
                        : `${rule.accountIds.length} account(s)`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Cap: {rule.maxPerRun}/run</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {rule.lastRunAt
                        ? `Last run ${formatRelativeTime(rule.lastRunAt)}`
                        : 'Never run yet'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={testingRuleId === rule.id}
                      leftIcon={<FlaskConical className="h-3.5 w-3.5" />}
                      onClick={() => void handleTestRule(rule)}
                    >
                      Test
                    </Button>
                    <Button
                      variant={willForceDryRun ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={settings.killSwitch}
                      leftIcon={<Play className="h-3.5 w-3.5" />}
                      onClick={() => setRunTarget(rule)}
                    >
                      {willForceDryRun ? 'Run Dry-Run' : 'Run Now'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${rule.name}`}
                      onClick={() => onEditRule(rule)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${rule.name}`}
                      onClick={() => setDeleteTarget(rule)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--status-danger)]" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="flex items-start gap-3 border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-solid)]" />
        <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">
            Scheduled Automation (`/api/cron/daily?task=all` &amp; `/api/cron/mailbox-cleanup`)
          </p>
          <p className="mt-0.5">
            Configured in <code className="text-[var(--text-primary)]">vercel.json</code> at{' '}
            <code className="text-[var(--text-primary)]">30 3 * * *</code> (03:30 UTC) with{' '}
            <code className="text-[var(--text-primary)]">CRON_SECRET</code>. Executes Wave-1/Wave-2
            batches inside Vercel&apos;s 48,000ms budget with progressive Redis checkpoints and 30-day
            Gmail Trash undo logs.
          </p>
        </div>
      </Card>

      <Modal
        open={Boolean(testResult)}
        onClose={() => setTestResult(null)}
        title="Cleanup Rule Dry-Run Preview"
        description={testResult?.plainSummary}
        size="xl"
      >
        {testResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="accent">
                Matched: {testResult.totalMatched} email(s)
              </Badge>
              <code className="rounded bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                {testResult.gmailQuery}
              </code>
            </div>

            {testResult.perAccountCounts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {testResult.perAccountCounts.map((acc) => (
                  <Badge
                    key={acc.accountId}
                    variant={acc.error ? 'danger' : 'neutral'}
                  >
                    {acc.email}: {acc.error ? acc.error : `${acc.matched} matched`}
                  </Badge>
                ))}
              </div>
            )}

            {testResult.preview.length === 0 ? (
              <EmptyState
                title="0 messages matched"
                description="No emails matched this rule after applying allow-list, starred, and important protections."
              />
            ) : (
              <div className="max-h-96 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                {testResult.preview.map((msg) => (
                  <div key={`${msg.accountId}:${msg.id}`} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {msg.fromName || msg.fromEmail}
                      </span>
                      <span className="shrink-0 text-[var(--text-muted)]">
                        {formatRelativeTime(msg.date)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-medium text-[var(--text-secondary)]">
                      {msg.subject}
                    </p>
                    <p className="mt-0.5 truncate text-[var(--text-muted)]">{msg.accountEmail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(runTarget)}
        onClose={() => setRunTarget(null)}
        onConfirm={handleConfirmRun}
        isLoading={isMutating}
        title={
          runTarget && (!runTarget.firstRunCompleted || runTarget.dryRun)
            ? `Run dry-run for "${runTarget.name}"?`
            : `Execute "${runTarget?.name}" now?`
        }
        description={
          runTarget
            ? !runTarget.firstRunCompleted || runTarget.dryRun
              ? `This execution will run in safe dry-run mode (no emails will be trashed or deleted) across up to ${Math.min(runTarget.maxPerRun, settings.hardCapPerRun)} messages per account.`
              : `This will ${runTarget.action === 'delete' ? 'PERMANENTLY DELETE' : 'move to Trash'} up to ${Math.min(runTarget.maxPerRun, settings.hardCapPerRun)} matched messages per account. Allow-list, starred, and important guards remain active.`
            : ''
        }
        confirmLabel={
          runTarget && (!runTarget.firstRunCompleted || runTarget.dryRun)
            ? 'Run Dry-Run'
            : runTarget?.action === 'delete'
              ? 'Execute Permanent Delete'
              : 'Execute Cleanup'
        }
        variant={
          runTarget && !runTarget.dryRun && runTarget.firstRunCompleted ? 'danger' : 'primary'
        }
      />

      <Modal
        open={runAllOpen}
        onClose={() => !runningAll && setRunAllOpen(false)}
        title={`Run all ${activeRulesCount} active rules in safe batches`}
        description="Processes one rule & account pair per fast HTTP batch (~2–6s each) so Vercel never times out, leaving Starred, Important, Allow-listed, and main emails untouched."
        size="md"
      >
        <div className="space-y-4">
          {!runningAll && (
            <>
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1.5">
                <p>
                  <strong className="text-[var(--text-primary)]">{activeRulesCount}</strong> enabled
                  rule(s) across <strong className="text-[var(--text-primary)]">{accounts.length}</strong>{' '}
                  account(s) will run sequentially in fast micro-batches (cap:{' '}
                  <strong className="text-[var(--text-primary)]">{settings.hardCapPerRun}</strong> per batch).
                </p>
                <p>
                  Allow-list senders, Starred, and Important messages remain protected, and every
                  trashed email stays recoverable for 30 days.
                </p>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] p-3.5">
                <Switch
                  id="run-all-drain-mode"
                  checked={drainUntilEmpty}
                  onChange={setDrainUntilEmpty}
                  label="Deep Clean in Batches (clean until clutter is gone)"
                  description="Automatically repeats batches across your rules until 0 matched clutter emails remain (up to 10 passes), leaving only main emails."
                />
              </div>

              {activeDryRunCount > 0 && (
                <div className="rounded-[var(--radius-md)] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] p-3.5">
                  <Switch
                    id="run-all-promote-dry-run"
                    checked={promoteDryRun}
                    onChange={setPromoteDryRun}
                    label={`Move emails to Trash now for ${activeDryRunCount} Dry-Run rule(s)`}
                    description="When enabled, active rules still marked Dry-Run or first-run will switch to Live Trash and clean matched emails immediately."
                  />
                </div>
              )}
            </>
          )}

          {batchProgress && (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Pass {batchProgress.pass} · Batch {batchProgress.processedPairs} /{' '}
                  {batchProgress.totalPairs}
                </span>
                <span className="font-mono text-[11px] text-[var(--accent-solid)] tabular-numerals">
                  {Math.round(
                    (batchProgress.processedPairs / Math.max(1, batchProgress.totalPairs)) * 100,
                  )}
                  %
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-accent-gradient transition-[width] duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (batchProgress.processedPairs / Math.max(1, batchProgress.totalPairs)) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </div>

              <p className="truncate text-[11px] text-[var(--text-muted)]">
                Last batch: {batchProgress.currentLabel}
              </p>

              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="neutral">Matched: {batchProgress.matched}</Badge>
                <Badge variant="success">Trashed: {batchProgress.trashed}</Badge>
                {batchProgress.deleted > 0 && (
                  <Badge variant="danger">Deleted: {batchProgress.deleted}</Badge>
                )}
                {batchProgress.errors > 0 && (
                  <Badge variant="warning">Errors: {batchProgress.errors}</Badge>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            {runningAll ? (
              <Button
                variant="danger"
                size="sm"
                disabled={stopRequested}
                onClick={() => {
                  abortBatchRef.current = true;
                  setStopRequested(true);
                }}
              >
                {stopRequested ? 'Stopping after current batch...' : 'Stop After Batch'}
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => setRunAllOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Zap className="h-3.5 w-3.5" />}
                  onClick={() => void handleConfirmRunAll()}
                >
                  {drainUntilEmpty ? 'Start Deep Batch Cleanup' : 'Execute Batches Now'}
                </Button>
              </>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isMutating}
        title="Delete cleanup rule?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Past run logs remain stored for auditing and undo.`
            : ''
        }
        confirmLabel="Delete rule"
        variant="danger"
      />
    </div>
  );
}
