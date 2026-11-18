'use client';

import { useState } from 'react';
import { Sparkles, Upload, X } from 'lucide-react';
import {
  CELEBRATION_CALENDAR_SYSTEMS,
  CELEBRATION_CATEGORIES,
  CELEBRATION_CATEGORY_LABELS,
  CELEBRATION_DEFAULT_AUTHORITY,
  CELEBRATION_KINDS,
  CELEBRATION_POST_ON_OPTIONS,
  CELEBRATION_RULE_TYPES,
  type CelebrationCalendarSystem,
  type CelebrationCategory,
  type CelebrationKind,
  type CelebrationPostOn,
  type CelebrationRuleType,
} from '@/constants/celebrations';
import { API_ROUTES } from '@/constants/routes';
import sampleCelebrations from '@/data/samples/celebrations.sample.json';
import { Button } from '@/components/ui/button';
import type { CelebrationDayRecord } from '@/types/celebrations';

interface CelebrationFormModalProps {
  initial?: CelebrationDayRecord | null;
  initialTab?: 'manual' | 'ai' | 'import';
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function CelebrationFormModal({
  initial,
  initialTab = 'manual',
  onClose,
  onSaved,
  onToast,
}: CelebrationFormModalProps) {
  const isEdit = Boolean(initial);
  const [tab, setTab] = useState<'manual' | 'ai' | 'import'>(isEdit ? 'manual' : initialTab);
  const [submitting, setSubmitting] = useState(false);

  // Manual form fields
  const [keySlug, setKeySlug] = useState(initial?.key ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<CelebrationCategory>(
    initial?.category ?? 'indian-festival',
  );
  const [kind, setKind] = useState<CelebrationKind>(initial?.kind ?? 'variable');
  const [fixedMonth, setFixedMonth] = useState(initial?.fixed?.month ?? 1);
  const [fixedDay, setFixedDay] = useState(initial?.fixed?.day ?? 1);
  const [ruleType, setRuleType] = useState<CelebrationRuleType>(
    initial?.rule?.type ?? 'nth-weekday',
  );
  const [ruleMonth, setRuleMonth] = useState(initial?.rule?.month ?? 10);
  const [ruleWeekday, setRuleWeekday] = useState(initial?.rule?.weekday ?? 2);
  const [ruleN, setRuleN] = useState(initial?.rule?.n ?? 2);
  const [ruleDayOfYear, setRuleDayOfYear] = useState(initial?.rule?.dayOfYear ?? 256);
  const [ruleBaseKey, setRuleBaseKey] = useState(initial?.rule?.baseKey ?? 'diwali');
  const [ruleOffsetDays, setRuleOffsetDays] = useState(initial?.rule?.offsetDays ?? 2);
  const [calendarSystem, setCalendarSystem] = useState<CelebrationCalendarSystem>(
    initial?.variableInfo?.calendarSystem ?? 'hindu-lunar',
  );
  const [authority, setAuthority] = useState(
    initial?.variableInfo?.authority ?? CELEBRATION_DEFAULT_AUTHORITY,
  );
  const [searchHintsText, setSearchHintsText] = useState(
    initial?.variableInfo?.searchHints?.join(', ') ?? '',
  );
  const [regionNotes, setRegionNotes] = useState(initial?.variableInfo?.regionNotes ?? '');
  const [summary, setSummary] = useState(initial?.summary ?? '');
  const [postOn, setPostOn] = useState<CelebrationPostOn>(initial?.postPolicy?.postOn ?? 'day');
  const [leadDays, setLeadDays] = useState(initial?.postPolicy?.leadDays ?? 3);
  const [tone, setTone] = useState(initial?.postPolicy?.tone ?? 'Warm, authentic, concise');
  const [motifsText, setMotifsText] = useState(initial?.imageHints?.motifs?.join(', ') ?? '');
  const [avoidImageText, setAvoidImageText] = useState(
    initial?.imageHints?.avoid?.join(', ') ?? 'deities, text on national flag',
  );
  const [regionsText, setRegionsText] = useState(initial?.regions?.join(', ') ?? 'IN');
  const [active, setActive] = useState(initial?.active ?? true);

  // AI Suggest tab
  const [aiTopic, setAiTopic] = useState('');
  const [suggesting, setSuggesting] = useState(false);

  // JSON Import tab
  const [importJson, setImportJson] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  const handleAiSuggest = async () => {
    if (!aiTopic.trim()) return;
    setSuggesting(true);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATIONS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'ai-suggest', topic: aiTopic.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'AI suggestion failed');
      }
      const d = json.data.draft;
      setKeySlug(d.key ?? '');
      setTitle(d.title ?? '');
      setCategory(d.category ?? 'custom');
      setKind(d.kind ?? 'variable');
      if (d.fixed) {
        setFixedMonth(d.fixed.month);
        setFixedDay(d.fixed.day);
      }
      if (d.rule) {
        setRuleType(d.rule.type);
        if (d.rule.month) setRuleMonth(d.rule.month);
        if (d.rule.weekday !== undefined) setRuleWeekday(d.rule.weekday);
        if (d.rule.n !== undefined) setRuleN(d.rule.n);
        if (d.rule.dayOfYear) setRuleDayOfYear(d.rule.dayOfYear);
      }
      if (d.variableInfo) {
        setCalendarSystem(d.variableInfo.calendarSystem);
        setAuthority(d.variableInfo.authority || CELEBRATION_DEFAULT_AUTHORITY);
        setSearchHintsText((d.variableInfo.searchHints ?? []).join(', '));
        setRegionNotes(d.variableInfo.regionNotes ?? '');
      }
      setSummary(d.summary ?? '');
      setPostOn(d.postPolicy?.postOn ?? 'day');
      setLeadDays(d.postPolicy?.leadDays ?? 3);
      setTone(d.postPolicy?.tone ?? 'Warm, authentic, concise');
      setMotifsText((d.imageHints?.motifs ?? []).join(', '));
      setAvoidImageText((d.imageHints?.avoid ?? []).join(', '));
      setRegionsText((d.regions ?? ['IN']).join(', '));
      setTab('manual');
      onToast('AI populated the celebration draft — review and save.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI suggestion failed', 'error');
    } finally {
      setSuggesting(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        ...(isEdit ? {} : { key: keySlug.trim().toLowerCase() }),
        title: title.trim(),
        category,
        kind,
        fixed: kind === 'fixed' ? { month: Number(fixedMonth), day: Number(fixedDay) } : undefined,
        rule:
          kind === 'computed'
            ? ruleType === 'day-of-year'
              ? { type: 'day-of-year', dayOfYear: Number(ruleDayOfYear) }
              : ruleType === 'nth-weekday'
                ? {
                    type: 'nth-weekday',
                    month: Number(ruleMonth),
                    weekday: Number(ruleWeekday),
                    n: Number(ruleN),
                  }
                : {
                    type: 'offset-from',
                    baseKey: ruleBaseKey.trim(),
                    offsetDays: Number(ruleOffsetDays),
                  }
            : undefined,
        variableInfo:
          kind === 'variable'
            ? {
                calendarSystem,
                authority: authority.trim() || CELEBRATION_DEFAULT_AUTHORITY,
                searchHints: searchHintsText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                regionNotes: regionNotes.trim(),
              }
            : undefined,
        summary: summary.trim(),
        postPolicy: {
          postOn,
          leadDays: Number(leadDays),
          tone: tone.trim() || 'Warm, authentic, concise',
          avoidTopics: [],
        },
        imageHints: {
          motifs: motifsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          mood: 'refined, modern, minimal',
          avoid: avoidImageText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        regions: regionsText
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        active,
      };

      const url = isEdit
        ? API_ROUTES.ADMIN_CELEBRATION_ITEM(initial!.key)
        : API_ROUTES.ADMIN_CELEBRATIONS;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Save failed');
      }
      onToast(isEdit ? 'Celebration updated.' : 'Celebration created.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportSubmit = async () => {
    setSubmitting(true);
    try {
      const parsed = JSON.parse(importJson);
      const items = Array.isArray(parsed) ? parsed : parsed.items;
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATIONS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'import', items, overwriteExisting }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Import failed');
      }
      onToast(
        `Imported celebrations: ${json.data.created} created, ${json.data.updated} updated, ${json.data.skipped} skipped.`,
        'success',
      );
      onSaved();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid JSON or import error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-border bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-base font-semibold text-foreground">
            {isEdit ? `Edit ${initial?.title}` : 'Add Celebration'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isEdit && (
          <div className="flex border-b border-border px-6">
            {(['manual', 'ai', 'import'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`border-b-2 px-4 py-2.5 text-xs font-medium capitalize transition ${
                  tab === t
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {t === 'ai' ? 'AI Suggest' : t === 'import' ? 'JSON Import' : 'Manual Form'}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'ai' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Describe a festival, national day, or engineering milestone and AI will classify it
                as fixed, computed, or variable with search hints and respectful visual guardrails.
              </p>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="e.g. Chhath Puja, World Open Source Day, Karwa Chauth..."
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
              />
              <Button onClick={handleAiSuggest} disabled={suggesting || !aiTopic.trim()}>
                <Sparkles className="mr-1.5 h-4 w-4" />
                {suggesting ? 'Generating definition…' : 'Generate Celebration Draft'}
              </Button>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Paste JSON containing an <code className="font-mono">items</code> array of
                  celebration definitions.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setImportJson(JSON.stringify(sampleCelebrations, null, 2))}
                >
                  Load sample JSON
                </Button>
              </div>
              <textarea
                rows={12}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='{ "items": [ ... ] }'
                className="w-full rounded-lg border border-border bg-card p-3 font-mono text-xs text-foreground"
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                Overwrite existing keys if already present
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button onClick={handleImportSubmit} disabled={submitting || !importJson.trim()}>
                  <Upload className="mr-1.5 h-4 w-4" />
                  {submitting ? 'Importing…' : 'Import JSON'}
                </Button>
              </div>
            </div>
          )}

          {tab === 'manual' && (
            <form onSubmit={handleSaveManual} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-muted-foreground">
                  Title
                  <input
                    required
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (!isEdit && !keySlug) {
                        setKeySlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-+|-+$/g, ''),
                        );
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Slug Key
                  <input
                    required
                    disabled={isEdit}
                    value={keySlug}
                    onChange={(e) => setKeySlug(e.target.value)}
                    placeholder="e.g. bhai-dooj"
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground disabled:opacity-60"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-muted-foreground">
                  Date Type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as CelebrationKind)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  >
                    {CELEBRATION_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground">
                  Category
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CelebrationCategory)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  >
                    {CELEBRATION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CELEBRATION_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground">
                  Regions (comma-separated)
                  <input
                    value={regionsText}
                    onChange={(e) => setRegionsText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>

              {kind === 'fixed' && (
                <div className="grid gap-3 rounded-xl border border-border bg-card/60 p-3 sm:grid-cols-2">
                  <label className="text-xs text-muted-foreground">
                    Month (1-12)
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={fixedMonth}
                      onChange={(e) => setFixedMonth(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Day (1-31)
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={fixedDay}
                      onChange={(e) => setFixedDay(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                    />
                  </label>
                </div>
              )}

              {kind === 'computed' && (
                <div className="space-y-3 rounded-xl border border-border bg-card/60 p-3">
                  <label className="block text-xs text-muted-foreground">
                    Computation Rule
                    <select
                      value={ruleType}
                      onChange={(e) => setRuleType(e.target.value as CelebrationRuleType)}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                    >
                      {CELEBRATION_RULE_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                  </label>
                  {ruleType === 'day-of-year' && (
                    <label className="block text-xs text-muted-foreground">
                      Day of Year (1-366, e.g. 256)
                      <input
                        type="number"
                        min={1}
                        max={366}
                        value={ruleDayOfYear}
                        onChange={(e) => setRuleDayOfYear(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                      />
                    </label>
                  )}
                  {ruleType === 'nth-weekday' && (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className="text-xs text-muted-foreground">
                        Month (1-12)
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={ruleMonth}
                          onChange={(e) => setRuleMonth(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs text-muted-foreground">
                        Weekday (0=Sun..6=Sat)
                        <input
                          type="number"
                          min={0}
                          max={6}
                          value={ruleWeekday}
                          onChange={(e) => setRuleWeekday(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs text-muted-foreground">
                        Nth (1-5 or -1 last)
                        <input
                          type="number"
                          min={-1}
                          max={5}
                          value={ruleN}
                          onChange={(e) => setRuleN(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                        />
                      </label>
                    </div>
                  )}
                  {ruleType === 'offset-from' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="text-xs text-muted-foreground">
                        Base Celebration Key
                        <input
                          value={ruleBaseKey}
                          onChange={(e) => setRuleBaseKey(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs text-muted-foreground">
                        Offset Days (+/-)
                        <input
                          type="number"
                          value={ruleOffsetDays}
                          onChange={(e) => setRuleOffsetDays(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {kind === 'variable' && (
                <div className="space-y-3 rounded-xl border border-border bg-card/60 p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="text-xs text-muted-foreground">
                      Calendar System
                      <select
                        value={calendarSystem}
                        onChange={(e) =>
                          setCalendarSystem(e.target.value as CelebrationCalendarSystem)
                        }
                        className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                      >
                        {CELEBRATION_CALENDAR_SYSTEMS.map((cs) => (
                          <option key={cs} value={cs}>
                            {cs}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Reference Authority
                      <input
                        value={authority}
                        onChange={(e) => setAuthority(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                      />
                    </label>
                  </div>
                  <label className="block text-xs text-muted-foreground">
                    Search Hints (alternate names, comma-separated)
                    <input
                      value={searchHintsText}
                      onChange={(e) => setSearchHintsText(e.target.value)}
                      placeholder="Rangwali Holi, Dhulandi"
                      className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                    />
                  </label>
                  <label className="block text-xs text-muted-foreground">
                    Regional Notes
                    <input
                      value={regionNotes}
                      onChange={(e) => setRegionNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
                    />
                  </label>
                </div>
              )}

              <label className="block text-xs text-muted-foreground">
                Summary
                <textarea
                  required
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-muted-foreground">
                  Post On
                  <select
                    value={postOn}
                    onChange={(e) => setPostOn(e.target.value as CelebrationPostOn)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  >
                    {CELEBRATION_POST_ON_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground">
                  Lead Days
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={leadDays}
                    onChange={(e) => setLeadDays(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Tone
                  <input
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-muted-foreground">
                  Image Motifs (comma-separated)
                  <input
                    value={motifsText}
                    onChange={(e) => setMotifsText(e.target.value)}
                    placeholder="warm diya light, geometric symmetry"
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Image Avoid Rules (comma-separated)
                  <input
                    value={avoidImageText}
                    onChange={(e) => setAvoidImageText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                Active (included in LinkedIn scheduler, cron verification, and public calendar)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Celebration'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
