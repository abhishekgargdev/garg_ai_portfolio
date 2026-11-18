'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CELEBRATION_CATEGORY_LABELS,
  CELEBRATION_KIND_LABELS,
  CELEBRATION_OCCURRENCE_STATUS_LABELS,
  RELIGIOUS_CELEBRATION_POST_GUIDELINES,
} from '@/constants/celebrations';
import { API_ROUTES } from '@/constants/routes';
import { Button } from '@/components/ui/button';
import type {
  CelebrationListItem,
  CelebrationOccurrenceRecord,
} from '@/types/celebrations';

interface CelebrationDetailDrawerProps {
  item: CelebrationListItem | null;
  onClose: () => void;
  onRefresh: () => void;
  onEdit: (item: CelebrationListItem) => void;
  onToast: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

function StatusBadge({ status }: { status: CelebrationOccurrenceRecord['status'] }) {
  const styles: Record<CelebrationOccurrenceRecord['status'], string> = {
    verified: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    computed: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    manual_override: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    needs_review: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    unverified: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {status === 'verified' || status === 'computed' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : status === 'manual_override' ? (
        <Lock className="h-3 w-3" />
      ) : status === 'needs_review' ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <Clock className="h-3 w-3" />
      )}
      {CELEBRATION_OCCURRENCE_STATUS_LABELS[status]}
    </span>
  );
}

export function CelebrationDetailDrawer({
  item,
  onClose,
  onRefresh,
  onEdit,
  onToast,
}: CelebrationDetailDrawerProps) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(
    item?.nextOccurrence?.year ?? currentYear,
  );
  const [verifying, setVerifying] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  const [overrideDate, setOverrideDate] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [editingOccId, setEditingOccId] = useState<string | null>(null);

  if (!item) return null;

  const { day, occurrences } = item;
  const activeOccurrence =
    occurrences.find((o) => o.year === selectedYear) ??
    item.nextOccurrence ??
    occurrences[0] ??
    null;

  const handleVerifyNow = async (yearToVerify: number) => {
    setVerifying(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_VERIFY(day.key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: yearToVerify, force: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Verification failed');
      }
      onToast(
        `${day.title} (${yearToVerify}): ${json.data.status} — ${json.data.resolvedDate}`,
        json.data.status === 'needs_review' ? 'info' : 'success',
      );
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveOverride = async (occ: CelebrationOccurrenceRecord) => {
    if (!overrideDate) {
      onToast('Enter a valid YYYY-MM-DD date.', 'error');
      return;
    }
    setSavingOverride(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_OCCURRENCE_OVERRIDE(occ.id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: overrideDate,
          reason: overrideReason.trim() || 'Admin manual verification & lock',
          lockedByAdmin: true,
          unlockOnly: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Override failed');
      }
      onToast(
        `Locked ${day.title} (${occ.year}) to ${overrideDate}${json.data.rescheduledPosts > 0 ? ` · rescheduled ${json.data.rescheduledPosts} post(s)` : ''}.`,
        'success',
      );
      setEditingOccId(null);
      setOverrideReason('');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Override failed', 'error');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleUnlock = async (occ: CelebrationOccurrenceRecord) => {
    setSavingOverride(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_OCCURRENCE_OVERRIDE(occ.id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Unlocked by admin for automatic verification',
          lockedByAdmin: false,
          unlockOnly: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Unlock failed');
      }
      onToast(`Unlocked ${day.title} (${occ.year}).`, 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unlock failed', 'error');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleToggleActive = async () => {
    setTogglingActive(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_ITEM(day.key), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !day.active }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Update failed');
      }
      onToast(
        `${day.title} ${!day.active ? 'activated' : 'deactivated'}.`,
        'success',
      );
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setTogglingActive(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_ITEM(day.key), {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Delete failed');
      }
      onToast(`Deleted ${day.title}.`, 'success');
      onClose();
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const isReligious =
    day.category === 'indian-festival' || day.category === 'religious-global';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-background shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                {CELEBRATION_KIND_LABELS[day.kind]}
              </span>
              <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {CELEBRATION_CATEGORY_LABELS[day.category]}
              </span>
              {!day.active && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">
                  Inactive
                </span>
              )}
            </div>
            <h2 className="mt-1.5 truncate text-lg font-semibold text-foreground">{day.title}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Slug: <code className="font-mono">{day.key}</code> · Regions: {day.regions.join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Summary & Actions */}
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm leading-relaxed text-foreground/90">{day.summary}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => handleVerifyNow(activeOccurrence?.year ?? currentYear)}
                disabled={verifying}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
                {verifying ? 'Verifying…' : `Verify ${activeOccurrence?.year ?? currentYear} now`}
              </Button>
              <Button size="sm" variant="outline" onClick={() => onEdit(item)}>
                Edit definition
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleToggleActive}
                disabled={togglingActive}
              >
                {day.active ? 'Disable' : 'Activate'}
              </Button>
              {!day.isBuiltIn && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete
                </Button>
              )}
            </div>
          </div>

          {/* Rule / Variable Info */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Date Resolution Rule
              </h3>
              {day.kind === 'fixed' && day.fixed && (
                <p className="mt-2 text-sm text-foreground">
                  Fixed annually on Month {day.fixed.month}, Day {day.fixed.day}.
                </p>
              )}
              {day.kind === 'computed' && day.rule && (
                <p className="mt-2 text-sm text-foreground">
                  Computed via <code className="font-mono text-primary">{day.rule.type}</code>
                  {day.rule.type === 'day-of-year' && ` (Day #${day.rule.dayOfYear})`}
                  {day.rule.type === 'nth-weekday' &&
                    ` (Month ${day.rule.month}, occurrence ${day.rule.n}, weekday ${day.rule.weekday})`}
                  {day.rule.type === 'offset-from' &&
                    ` (${day.rule.offsetDays}d from ${day.rule.baseKey})`}
                </p>
              )}
              {day.kind === 'variable' && day.variableInfo && (
                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <p className="text-sm text-foreground">
                    Calendar: <span className="font-medium">{day.variableInfo.calendarSystem}</span>
                  </p>
                  <p>Authority: {day.variableInfo.authority}</p>
                  {day.variableInfo.searchHints.length > 0 && (
                    <p>Search hints: {day.variableInfo.searchHints.join(', ')}</p>
                  )}
                  {day.variableInfo.regionNotes && (
                    <p className="pt-1 text-amber-300/90">{day.variableInfo.regionNotes}</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                LinkedIn Post & Visual Policy
              </h3>
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                <p className="text-sm text-foreground">
                  Post on: <span className="font-medium capitalize">{day.postPolicy.postOn}</span> ·
                  Lead {day.postPolicy.leadDays}d
                </p>
                <p>Tone: {day.postPolicy.tone}</p>
                {day.imageHints.motifs.length > 0 && (
                  <p>Visual motifs: {day.imageHints.motifs.slice(0, 3).join(', ')}</p>
                )}
                {day.imageHints.avoid.length > 0 && (
                  <p className="text-rose-300/90">
                    Avoid: {day.imageHints.avoid.slice(0, 3).join(', ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          {isReligious && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Respectful Festival Post Guidance
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone}
              </p>
              <p className="mt-2 rounded-lg border border-border bg-background/60 p-2.5 text-xs italic text-foreground/85">
                &ldquo;
                {RELIGIOUS_CELEBRATION_POST_GUIDELINES.sampleTemplates[0].replace(
                  '{{title}}',
                  day.title,
                )}
                &rdquo;
              </p>
            </div>
          )}

          {/* Occurrences History by Year */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                Occurrences & Verification History
              </h3>
              <div className="flex items-center gap-1">
                {[currentYear, currentYear + 1, currentYear + 2].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      selectedYear === yr
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>

            {occurrences.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No occurrences recorded yet for {day.title}. Click &ldquo;Verify now&rdquo; to
                resolve {selectedYear}.
              </div>
            ) : (
              <div className="space-y-3">
                {occurrences.map((occ) => {
                  const isEditing = editingOccId === occ.id;
                  return (
                    <div
                      key={occ.id}
                      className={`rounded-xl border p-4 transition ${
                        occ.year === selectedYear
                          ? 'border-primary/50 bg-card'
                          : 'border-border bg-card/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {occ.year} → {occ.date}
                          </span>
                          <StatusBadge status={occ.status} />
                          <span className="text-xs text-muted-foreground">
                            {Math.round(occ.confidence * 100)}% conf · {occ.verifiedBy}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleVerifyNow(occ.year)}
                            disabled={verifying}
                          >
                            Verify {occ.year}
                          </Button>
                          {occ.lockedByAdmin ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleUnlock(occ)}
                              disabled={savingOverride}
                            >
                              <Unlock className="mr-1 h-3.5 w-3.5" />
                              Unlock
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingOccId(isEditing ? null : occ.id);
                                setOverrideDate(occ.date);
                              }}
                            >
                              <Lock className="mr-1 h-3.5 w-3.5" />
                              Edit & lock
                            </Button>
                          )}
                        </div>
                      </div>

                      {occ.observanceDates.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {occ.observanceDates.map((obs) => (
                            <span
                              key={`${obs.label}-${obs.date}`}
                              className="rounded bg-violet-500/15 px-2 py-0.5 text-xs text-violet-300"
                            >
                              {obs.label}: {obs.date}
                            </span>
                          ))}
                        </div>
                      )}

                      {occ.previousDate && occ.previousDate !== occ.date && (
                        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-300">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Shifted from previous date {occ.previousDate}
                        </p>
                      )}

                      {isEditing && (
                        <div className="mt-3 space-y-2 rounded-lg border border-border bg-background p-3">
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="text-xs text-muted-foreground">
                              Verified Date (YYYY-MM-DD)
                              <input
                                type="date"
                                value={overrideDate}
                                onChange={(e) => setOverrideDate(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
                              />
                            </label>
                            <label className="text-xs text-muted-foreground">
                              Reason / Source note
                              <input
                                type="text"
                                value={overrideReason}
                                onChange={(e) => setOverrideReason(e.target.value)}
                                placeholder="e.g. Confirmed via Drik Panchang New Delhi"
                                className="mt-1 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
                              />
                            </label>
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingOccId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleSaveOverride(occ)}
                              disabled={savingOverride}
                            >
                              {savingOverride ? 'Saving…' : 'Save & Lock Date'}
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Sources */}
                      {occ.sources.length > 0 && (
                        <div className="mt-3 border-t border-border/70 pt-2.5">
                          <p className="text-xs font-medium text-muted-foreground">
                            Verified Sources ({occ.sources.length})
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {occ.sources.map((src, idx) => (
                              <li
                                key={`${src.url}-${idx}`}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {src.domain} — {src.titleSnippet || src.url}
                                  </span>
                                </a>
                                <span className="shrink-0 font-mono text-muted-foreground">
                                  {src.dateFound}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Change log */}
                      {occ.changeLog.length > 0 && (
                        <div className="mt-3 border-t border-border/70 pt-2.5">
                          <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <History className="h-3 w-3" />
                            Change Log
                          </p>
                          <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                            {occ.changeLog
                              .slice()
                              .reverse()
                              .map((log, i) => (
                                <li key={`${log.at}-${i}`}>
                                  <span className="font-mono text-foreground">
                                    {log.from ?? 'unset'} → {log.to}
                                  </span>{' '}
                                  ({log.by}) — {log.reason}
                                </li>
                              ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
