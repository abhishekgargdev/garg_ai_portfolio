'use client';

import { useEffect, useState } from 'react';
import { AlertOctagon, Plus, Save, ShieldCheck, X } from 'lucide-react';
import {
  LINKEDIN_CANONICAL_POST_TYPES,
  LINKEDIN_POST_TYPE_LABELS,
  type LinkedinCanonicalPostType,
} from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  ErrorState,
  FormField,
  Input,
  Select,
  Skeleton,
  TagInput,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { SchedulerSettingsRecord } from '@/types/linkedin';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
];

export interface SchedulerSettingsPanelProps {
  onUpdated?: (settings: SchedulerSettingsRecord) => void;
}

export function SchedulerSettingsPanel({ onUpdated }: SchedulerSettingsPanelProps) {
  const toast = useToast();
  const settingsApi = useApi<SchedulerSettingsRecord>(API_ROUTES.ADMIN_LINKEDIN_SETTINGS);

  const [draft, setDraft] = useState<SchedulerSettingsRecord | null>(null);
  const [newQuietDate, setNewQuietDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settingsApi.data) {
      setDraft(settingsApi.data);
    }
  }, [settingsApi.data]);

  if (settingsApi.isLoading && !draft) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (settingsApi.error || !draft) {
    return (
      <ErrorState
        title="Unable to load scheduler settings"
        description={settingsApi.error?.message || 'Check your connection and retry.'}
        onRetry={() => void settingsApi.mutate()}
      />
    );
  }

  const toggleAutopilotType = (postType: LinkedinCanonicalPostType) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.autopilotTypes.includes(postType);
      return {
        ...prev,
        autopilotTypes: exists
          ? prev.autopilotTypes.filter((t) => t !== postType)
          : [...prev.autopilotTypes, postType],
      };
    });
  };

  const addQuietDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newQuietDate)) {
      toast.error('Pick a valid quiet date first.');
      return;
    }
    if (draft.quietDates.includes(newQuietDate)) {
      toast.info('That date is already in your quiet dates list.');
      return;
    }
    setDraft((prev) =>
      prev ? { ...prev, quietDates: [...prev.quietDates, newQuietDate].sort() } : prev,
    );
    setNewQuietDate('');
  };

  const removeQuietDate = (dateKey: string) => {
    setDraft((prev) =>
      prev ? { ...prev, quietDates: prev.quietDates.filter((d) => d !== dateKey) } : prev,
    );
  };

  const handleSave = async () => {
    if (!draft) return;
    setIsSaving(true);
    try {
      const res = await http.put<SchedulerSettingsRecord>(API_ROUTES.ADMIN_LINKEDIN_SETTINGS, {
        timezone: draft.timezone,
        approvalRequiredDefault: draft.approvalRequiredDefault,
        autopilotTypes: draft.autopilotTypes,
        globalKillSwitch: draft.globalKillSwitch,
        maxPostsPerDay: draft.maxPostsPerDay,
        maxPostsPerWeek: draft.maxPostsPerWeek,
        minHoursBetweenPosts: draft.minHoursBetweenPosts,
        quietDates: draft.quietDates,
        graceDays: draft.graceDays,
        generationWindowDays: draft.generationWindowDays,
        requireVerifiedSources: draft.requireVerifiedSources,
        blockedWords: draft.blockedWords,
        retryLimit: draft.retryLimit,
      });
      setDraft(res.data);
      await settingsApi.mutate(res.data, false);
      onUpdated?.(res.data);
      toast.success('Scheduler settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save scheduler settings');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Global Kill Switch */}
      <section
        className={cn(
          'rounded-[var(--radius-lg)] border p-4 sm:p-5 transition-colors',
          draft.globalKillSwitch
            ? 'border-rose-500/50 bg-rose-500/10'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertOctagon
              className={cn(
                'mt-0.5 h-5 w-5 shrink-0',
                draft.globalKillSwitch ? 'text-rose-400' : 'text-[var(--accent-teal)]',
              )}
            />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Global Publishing Kill Switch
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {draft.globalKillSwitch
                  ? 'PAUSED: All automated daily publishing and autopilot rules are halted until turned off.'
                  : 'Active: Daily cron publishes approved scheduled posts within configured caps and safety rules.'}
              </p>
            </div>
          </div>
          <label className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.globalKillSwitch}
              onChange={(e) =>
                setDraft((prev) => (prev ? { ...prev, globalKillSwitch: e.target.checked } : prev))
              }
              className="h-4 w-4 accent-rose-500"
            />
            <span>{draft.globalKillSwitch ? 'Kill Switch ON' : 'Pause All Publishing'}</span>
          </label>
        </div>
      </section>

      {/* Core Schedule & Safety Controls */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Daily Cron Cadence, Caps & Safety Rules
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Single daily Vercel cron runs at 09:00 AM IST (<code className="text-[var(--text-secondary)]">30 3 * * *</code>) via{' '}
              <code className="text-[var(--text-secondary)]">/api/cron/daily?task=all</code>.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSaving}
            onClick={handleSave}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Settings
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Timezone (IANA)" htmlFor="sched-tz">
            <Select
              id="sched-tz"
              value={COMMON_TIMEZONES.includes(draft.timezone) ? draft.timezone : 'Asia/Kolkata'}
              onChange={(e) =>
                setDraft((prev) => (prev ? { ...prev, timezone: e.target.value } : prev))
              }
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Max Posts / Day (1–5)" htmlFor="sched-max-day">
            <Input
              id="sched-max-day"
              type="number"
              min={1}
              max={5}
              value={draft.maxPostsPerDay}
              onChange={(e) =>
                setDraft((prev) =>
                  prev ? { ...prev, maxPostsPerDay: Math.max(1, Number(e.target.value) || 1) } : prev,
                )
              }
            />
          </FormField>

          <FormField label="Max Posts / Week (1–21)" htmlFor="sched-max-week">
            <Input
              id="sched-max-week"
              type="number"
              min={1}
              max={21}
              value={draft.maxPostsPerWeek}
              onChange={(e) =>
                setDraft((prev) =>
                  prev
                    ? { ...prev, maxPostsPerWeek: Math.max(1, Number(e.target.value) || 1) }
                    : prev,
                )
              }
            />
          </FormField>

          <FormField label="Min Hours Between Posts" htmlFor="sched-min-hours">
            <Input
              id="sched-min-hours"
              type="number"
              min={0}
              max={168}
              value={draft.minHoursBetweenPosts}
              onChange={(e) =>
                setDraft((prev) =>
                  prev
                    ? { ...prev, minHoursBetweenPosts: Math.max(0, Number(e.target.value) || 0) }
                    : prev,
                )
              }
            />
          </FormField>

          <FormField
            label="Grace Period (Days)"
            htmlFor="sched-grace"
            hint="Overdue posts past grace days are marked skipped."
          >
            <Input
              id="sched-grace"
              type="number"
              min={0}
              max={30}
              value={draft.graceDays}
              onChange={(e) =>
                setDraft((prev) =>
                  prev ? { ...prev, graceDays: Math.max(0, Number(e.target.value) || 0) } : prev,
                )
              }
            />
          </FormField>

          <FormField
            label="Generation Window (Days)"
            htmlFor="sched-gen-window"
            hint="How many days ahead Content Plan rules auto-draft."
          >
            <Input
              id="sched-gen-window"
              type="number"
              min={1}
              max={30}
              value={draft.generationWindowDays}
              onChange={(e) =>
                setDraft((prev) =>
                  prev
                    ? { ...prev, generationWindowDays: Math.max(1, Number(e.target.value) || 7) }
                    : prev,
                )
              }
            />
          </FormField>

          <FormField
            label="Transient Retry Limit"
            htmlFor="sched-retry-limit"
            hint="429/5xx errors roll to next day up to this count."
          >
            <Input
              id="sched-retry-limit"
              type="number"
              min={1}
              max={10}
              value={draft.retryLimit}
              onChange={(e) =>
                setDraft((prev) =>
                  prev ? { ...prev, retryLimit: Math.max(1, Number(e.target.value) || 3) } : prev,
                )
              }
            />
          </FormField>
        </div>

        {/* Approval & Verification Toggles */}
        <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <label className="flex min-h-11 items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.approvalRequiredDefault}
              onChange={(e) =>
                setDraft((prev) =>
                  prev ? { ...prev, approvalRequiredDefault: e.target.checked } : prev,
                )
              }
              className="mt-0.5 h-4 w-4 accent-[var(--accent-teal)]"
            />
            <span>
              <strong className="block text-[var(--text-primary)]">
                Require manual approval by default
              </strong>
              <span className="text-[var(--text-muted)]">
                New content plan drafts land in Review Queue unless explicitly set to autopilot.
              </span>
            </span>
          </label>

          <label className="flex min-h-11 items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.requireVerifiedSources}
              onChange={(e) =>
                setDraft((prev) =>
                  prev ? { ...prev, requireVerifiedSources: e.target.checked } : prev,
                )
              }
              className="mt-0.5 h-4 w-4 accent-[var(--accent-teal)]"
            />
            <span>
              <strong className="block text-[var(--text-primary)]">
                Require verified sources for news posts
              </strong>
              <span className="text-[var(--text-muted)]">
                Blocks autopilot on any news post whose source has not passed URL verification.
              </span>
            </span>
          </label>
        </div>

        {/* Per-type Autopilot Allowlist */}
        <div className="border-t border-[var(--border-subtle)] pt-4">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-teal)]" />
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Autopilot-Eligible Post Types (empty = all posts require manual approval)
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {LINKEDIN_CANONICAL_POST_TYPES.map((type) => {
              const checked = draft.autopilotTypes.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleAutopilotType(type)}
                  aria-pressed={checked}
                  className={cn(
                    'min-h-11 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors cursor-pointer',
                    checked
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {LINKEDIN_POST_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiet Dates */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
          <FormField
            label="Quiet Dates (no automated publishing on these dates)"
            htmlFor="sched-quiet-date"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <Input
                  id="sched-quiet-date"
                  type="date"
                  value={newQuietDate}
                  onChange={(e) => setNewQuietDate(e.target.value)}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={addQuietDate}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Quiet Date
              </Button>
            </div>
          </FormField>
          {draft.quietDates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draft.quietDates.map((dk) => (
                <span
                  key={dk}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                >
                  <span>{dk}</span>
                  <button
                    type="button"
                    onClick={() => removeQuietDate(dk)}
                    aria-label={`Remove quiet date ${dk}`}
                    className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Blocked Words */}
        <div className="border-t border-[var(--border-subtle)] pt-4">
          <FormField
            label="Blocked Words / Hype Phrases"
            hint="Posts containing any of these phrases fail autopilot safety checks and move to Review Queue."
          >
            <TagInput
              value={draft.blockedWords}
              onChange={(next) =>
                setDraft((prev) => (prev ? { ...prev, blockedWords: next } : prev))
              }
              maxTags={60}
              placeholder="Add banned term and press Enter..."
            />
          </FormField>
        </div>
      </section>
    </div>
  );
}
