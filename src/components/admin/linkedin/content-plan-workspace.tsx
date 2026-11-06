'use client';

import { useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Eye,
  PenLine,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CONTENT_PLAN_RECURRENCE_KINDS,
  CONTENT_PLAN_SOURCE_POLICIES,
  LINKEDIN_CANONICAL_POST_TYPES,
  LINKEDIN_POST_LANGUAGES,
  LINKEDIN_POST_TONES,
  LINKEDIN_POST_TYPE_LABELS,
  WEEKDAY_NAMES,
  type ContentPlanRecurrenceKind,
  type ContentPlanSourcePolicy,
  type LinkedinCanonicalPostType,
  type LinkedinPostLanguage,
  type LinkedinPostTone,
} from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Modal,
  Select,
  Skeleton,
  TagInput,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type {
  ContentPlanRuleRecord,
  DailyGenerateTaskReport,
  PlanPreviewItem,
} from '@/types/linkedin';
import { LinkedinSubnav } from './linkedin-subnav';

interface RuleFormState {
  name: string;
  enabled: boolean;
  type: LinkedinCanonicalPostType;
  recurrenceKind: ContentPlanRecurrenceKind;
  weekdays: number[];
  dayOfMonth: number;
  datesText: string;
  category: string;
  topicHints: string[];
  tone: LinkedinPostTone;
  language: LinkedinPostLanguage;
  autopilot: boolean;
  maxPerWeek: number;
  leadDays: number;
  sourcePolicy: ContentPlanSourcePolicy;
}

const DEFAULT_FORM: RuleFormState = {
  name: '',
  enabled: true,
  type: 'news',
  recurrenceKind: 'weekly',
  weekdays: [1, 4],
  dayOfMonth: 1,
  datesText: '',
  category: 'tech-ai',
  topicHints: ['LLM engineering', 'Next.js production patterns'],
  tone: 'professional',
  language: 'English',
  autopilot: false,
  maxPerWeek: 2,
  leadDays: 3,
  sourcePolicy: 'verified-news-only',
};

export function ContentPlanWorkspace() {
  const toast = useToast();
  const rulesApi = useApi<ContentPlanRuleRecord[]>(API_ROUTES.ADMIN_LINKEDIN_PLAN);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [form, setForm] = useState<RuleFormState>(DEFAULT_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContentPlanRuleRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewData, setPreviewData] = useState<{
    timezone: string;
    startDate: string;
    endDate: string;
    items: PlanPreviewItem[];
  } | null>(null);

  const rules = rulesApi.data ?? [];

  const openCreate = () => {
    setEditingRuleId(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEdit = (rule: ContentPlanRuleRecord) => {
    setEditingRuleId(rule.id);
    setForm({
      name: rule.name,
      enabled: rule.enabled,
      type: rule.type,
      recurrenceKind: rule.recurrence.kind,
      weekdays: rule.recurrence.weekdays,
      dayOfMonth: rule.recurrence.dayOfMonth ?? 1,
      datesText: rule.recurrence.dates.join(', '),
      category: rule.category,
      topicHints: rule.topicHints,
      tone: rule.tone,
      language: rule.language,
      autopilot: rule.autopilot,
      maxPerWeek: rule.maxPerWeek,
      leadDays: rule.leadDays,
      sourcePolicy: rule.sourcePolicy,
    });
    setModalOpen(true);
  };

  const toggleWeekday = (wd: number) => {
    setForm((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(wd)
        ? prev.weekdays.filter((d) => d !== wd)
        : [...prev.weekdays, wd].sort((a, b) => a - b),
    }));
  };

  const handleSaveRule = async () => {
    if (!form.name.trim()) {
      toast.error('Rule name is required.');
      return;
    }
    const dates = form.datesText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

    const payload = {
      name: form.name.trim(),
      enabled: form.enabled,
      type: form.type,
      recurrence: {
        kind: form.recurrenceKind,
        weekdays: form.recurrenceKind === 'weekly' ? form.weekdays : [],
        dayOfMonth: form.recurrenceKind === 'monthly' ? form.dayOfMonth : null,
        dates: form.recurrenceKind === 'dates' ? dates : [],
      },
      category: form.category.trim(),
      topicHints: form.topicHints,
      tone: form.tone,
      language: form.language,
      autopilot: form.autopilot,
      maxPerWeek: form.maxPerWeek,
      leadDays: form.leadDays,
      sourcePolicy: form.sourcePolicy,
    };

    setIsSaving(true);
    try {
      if (editingRuleId) {
        await http.patch(API_ROUTES.ADMIN_LINKEDIN_PLAN_ITEM(editingRuleId), payload);
        toast.success('Content plan rule updated');
      } else {
        await http.post(API_ROUTES.ADMIN_LINKEDIN_PLAN, payload);
        toast.success('Content plan rule created');
      }
      setModalOpen(false);
      await rulesApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save rule');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEnabled = async (rule: ContentPlanRuleRecord) => {
    const prev = rulesApi.data;
    const nextEnabled = !rule.enabled;
    await rulesApi.mutate(
      rules.map((r) => (r.id === rule.id ? { ...r, enabled: nextEnabled } : r)),
      false,
    );
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_PLAN_ITEM(rule.id), { enabled: nextEnabled });
      toast.success(nextEnabled ? `Enabled "${rule.name}"` : `Paused "${rule.name}"`);
      await rulesApi.mutate();
    } catch (err) {
      await rulesApi.mutate(prev, false);
      toast.error(err instanceof Error ? err.message : 'Failed to toggle rule');
    }
  };

  const handlePreview14Days = async () => {
    setPreviewOpen(true);
    setIsLoadingPreview(true);
    try {
      const res = await http.get<{
        timezone: string;
        startDate: string;
        endDate: string;
        items: PlanPreviewItem[];
      }>(`${API_ROUTES.ADMIN_LINKEDIN_PLAN_PREVIEW}?days=14`);
      setPreviewData(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load 14-day preview');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleGenerateNow = async (ruleId?: string) => {
    setIsGenerating(true);
    setBusyId(ruleId ?? 'all');
    try {
      const res = await http.post<DailyGenerateTaskReport>(
        API_ROUTES.ADMIN_LINKEDIN_PLAN_GENERATE,
        ruleId ? { ruleId } : {},
      );
      toast.success(
        `Generated ${res.data.created.length} draft(s) (${res.data.skippedExisting} already existed)`,
      );
      if (previewOpen) {
        await handlePreview14Days();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setIsGenerating(false);
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <LinkedinSubnav />

      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">LinkedIn Content Plan</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Recurring rules that automatically draft grounded posts ahead of time into your Review
            Queue (or Autopilot if explicitly permitted).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePreview14Days}
            leftIcon={<Eye className="h-4 w-4" />}
          >
            Preview Next 14 Days
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isGenerating && busyId === 'all'}
            onClick={() => handleGenerateNow()}
            leftIcon={<Sparkles className="h-4 w-4" />}
          >
            Generate Now
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={openCreate}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New Plan Rule
          </Button>
        </div>
      </div>

      {rulesApi.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : rulesApi.error ? (
        <ErrorState
          title="Could not load content plan rules"
          description={rulesApi.error.message}
          onRetry={() => void rulesApi.mutate()}
        />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="h-5 w-5" />}
          title="No content plan rules yet"
          description="Create your first recurring schedule rule so daily cron drafts fresh posts automatically."
          action={
            <Button variant="primary" size="sm" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Create First Rule
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <article
              key={rule.id}
              className={cn(
                'rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] p-4 transition-opacity',
                rule.enabled
                  ? 'border-[var(--border-subtle)]'
                  : 'border-[var(--border-subtle)] opacity-65',
              )}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">{rule.name}</h2>
                    <span className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {LINKEDIN_POST_TYPE_LABELS[rule.type]}
                    </span>
                    <span
                      className={cn(
                        'rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-semibold',
                        rule.autopilot
                          ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300',
                      )}
                    >
                      {rule.autopilot ? 'Autopilot (if safe)' : 'Approval Required'}
                    </span>
                  </div>

                  {/* Plain-language summary */}
                  <p className="text-xs font-medium text-[var(--accent-teal)]">{rule.summary}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                    <span>Policy: {rule.sourcePolicy}</span>
                    <span>Max/week: {rule.maxPerWeek}</span>
                    <span>Lead: {rule.leadDays}d</span>
                    <span>Tone: {rule.tone}</span>
                    {rule.topicHints.length > 0 && (
                      <span>Hints: {rule.topicHints.join(', ')}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleToggleEnabled(rule)}
                  >
                    {rule.enabled ? 'Disable' : 'Enable'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!rule.enabled}
                    isLoading={isGenerating && busyId === rule.id}
                    onClick={() => handleGenerateNow(rule.id)}
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                  >
                    Generate Now
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(rule)}
                    leftIcon={<PenLine className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(rule)}
                    aria-label={`Delete ${rule.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Rule Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRuleId ? 'Edit Content Plan Rule' : 'New Content Plan Rule'}
      >
        <div className="space-y-4">
          <FormField label="Rule Name" htmlFor="plan-name" required>
            <Input
              id="plan-name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Mon & Thu Verified AI News"
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Post Type" htmlFor="plan-type">
              <Select
                id="plan-type"
                value={form.type}
                onChange={(e) =>
                  setForm((p) => ({ ...p, type: e.target.value as LinkedinCanonicalPostType }))
                }
              >
                {LINKEDIN_CANONICAL_POST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LINKEDIN_POST_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Recurrence" htmlFor="plan-rec">
              <Select
                id="plan-rec"
                value={form.recurrenceKind}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    recurrenceKind: e.target.value as ContentPlanRecurrenceKind,
                  }))
                }
              >
                {CONTENT_PLAN_RECURRENCE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {form.recurrenceKind === 'weekly' && (
            <FormField label="Weekdays">
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_NAMES.map((day, idx) => {
                  const active = form.weekdays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWeekday(idx)}
                      aria-pressed={active}
                      className={cn(
                        'min-h-10 rounded-[var(--radius-sm)] border px-2.5 text-xs font-medium cursor-pointer',
                        active
                          ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                      )}
                    >
                      {day.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </FormField>
          )}

          {form.recurrenceKind === 'monthly' && (
            <FormField label="Day of Month (1–31)" htmlFor="plan-dom">
              <Input
                id="plan-dom"
                type="number"
                min={1}
                max={31}
                value={form.dayOfMonth}
                onChange={(e) =>
                  setForm((p) => ({ ...p, dayOfMonth: Math.max(1, Number(e.target.value) || 1) }))
                }
              />
            </FormField>
          )}

          {form.recurrenceKind === 'dates' && (
            <FormField label="Specific Dates (comma-separated YYYY-MM-DD)" htmlFor="plan-dates">
              <Input
                id="plan-dates"
                value={form.datesText}
                onChange={(e) => setForm((p) => ({ ...p, datesText: e.target.value }))}
                placeholder="2026-08-15, 2026-09-15"
              />
            </FormField>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Source Policy" htmlFor="plan-source">
              <Select
                id="plan-source"
                value={form.sourcePolicy}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    sourcePolicy: e.target.value as ContentPlanSourcePolicy,
                  }))
                }
              >
                {CONTENT_PLAN_SOURCE_POLICIES.map((pol) => (
                  <option key={pol} value={pol}>
                    {pol}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Max / Week" htmlFor="plan-max-week">
              <Input
                id="plan-max-week"
                type="number"
                min={1}
                max={7}
                value={form.maxPerWeek}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maxPerWeek: Math.max(1, Number(e.target.value) || 1) }))
                }
              />
            </FormField>

            <FormField label="Lead Days" htmlFor="plan-lead">
              <Input
                id="plan-lead"
                type="number"
                min={0}
                max={30}
                value={form.leadDays}
                onChange={(e) =>
                  setForm((p) => ({ ...p, leadDays: Math.max(0, Number(e.target.value) || 0) }))
                }
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Tone" htmlFor="plan-tone">
              <Select
                id="plan-tone"
                value={form.tone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tone: e.target.value as LinkedinPostTone }))
                }
              >
                {LINKEDIN_POST_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Language" htmlFor="plan-lang">
              <Select
                id="plan-lang"
                value={form.language}
                onChange={(e) =>
                  setForm((p) => ({ ...p, language: e.target.value as LinkedinPostLanguage }))
                }
              >
                {LINKEDIN_POST_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <FormField label="Topic Hints">
            <TagInput
              value={form.topicHints}
              onChange={(next) => setForm((p) => ({ ...p, topicHints: next }))}
              maxTags={12}
              placeholder="Add topic focus and press Enter..."
            />
          </FormField>

          <label className="flex min-h-11 items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.autopilot}
              onChange={(e) => setForm((p) => ({ ...p, autopilot: e.target.checked }))}
              className="h-4 w-4 accent-[var(--accent-teal)]"
            />
            <span>
              Allow autopilot (only schedules automatically if this post type is also enabled in
              Scheduler Settings and passes every safety check)
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" isLoading={isSaving} onClick={handleSaveRule}>
              {editingRuleId ? 'Save Changes' : 'Create Rule'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 14-Day Preview Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Next 14 Days Content Plan Preview"
        description={
          previewData
            ? `${previewData.startDate} → ${previewData.endDate} (${previewData.timezone})`
            : 'Calculating upcoming schedule slots...'
        }
      >
        {isLoadingPreview ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : !previewData || previewData.items.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No upcoming slots matched enabled rules in the next 14 days.
          </p>
        ) : (
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {previewData.items.map((item) => (
              <div
                key={`${item.ruleId}-${item.date}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {item.date} ({item.weekdayLabel}) · {item.ruleName}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {item.suggestedSubject}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.quietDateSkipped ? (
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      Quiet Date
                    </span>
                  ) : item.alreadyExists ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Draft Exists
                    </span>
                  ) : (
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {item.autopilot ? 'Will Auto-Schedule' : 'Will Auto-Draft'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        isLoading={busyId === `del-${deleteTarget?.id}`}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusyId(`del-${deleteTarget.id}`);
          try {
            await http.delete(API_ROUTES.ADMIN_LINKEDIN_PLAN_ITEM(deleteTarget.id));
            toast.info(`Deleted rule "${deleteTarget.name}"`);
            setDeleteTarget(null);
            await rulesApi.mutate();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Delete failed');
          } finally {
            setBusyId(null);
          }
        }}
        title="Delete content plan rule?"
        description={`Existing drafts created by "${deleteTarget?.name ?? ''}" are kept, but no new drafts will be generated by this rule.`}
        confirmLabel="Delete Rule"
        variant="danger"
      />
    </div>
  );
}
