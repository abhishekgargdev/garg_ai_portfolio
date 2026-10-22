'use client';

import { useEffect, useState, type DragEvent } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  GripVertical,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { AI_PROVIDERS, type AiProviderName } from '@/constants/ai';
import {
  CHAT_PAGE_OPTIONS,
  CHAT_PRIVATE_FIELD_PRESETS,
  CHAT_TONE_OPTIONS,
} from '@/constants/chatbot';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { useApi } from '@/hooks';
import {
  Button,
  Card,
  ErrorState,
  FormField,
  FormSkeleton,
  Input,
  Select,
  Switch,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import type { ChatbotSettingsData } from '@/types/chatbot';

export function ChatSettingsForm() {
  const { toast } = useToast();
  const { data, error, isLoading, mutate } = useApi<ChatbotSettingsData>(
    API_ROUTES.ADMIN_CHATS_SETTINGS,
  );
  const [form, setForm] = useState<ChatbotSettingsData | null>(null);
  const [newSuggestion, setNewSuggestion] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (data) setForm(structuredClone(data));
  }, [data]);

  if (isLoading || (!form && !error)) return <FormSkeleton fields={8} />;
  if (error || !form) {
    return (
      <ErrorState
        title="Unable to load chatbot settings"
        description={error?.message ?? 'Settings unavailable.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const moveSuggestion = (from: number, to: number) => {
    if (to < 0 || to >= form.suggestedQuestions.length || from === to) return;
    const next = [...form.suggestedQuestions];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setForm({ ...form, suggestedQuestions: next });
  };

  const handleDragStart = (idx: number) => setDragIdx(idx);
  const handleDrop = (ev: DragEvent, targetIdx: number) => {
    ev.preventDefault();
    if (dragIdx !== null) moveSuggestion(dragIdx, targetIdx);
    setDragIdx(null);
  };

  const addSuggestion = () => {
    const clean = newSuggestion.trim();
    if (!clean || form.suggestedQuestions.length >= 8) return;
    setForm({ ...form, suggestedQuestions: [...form.suggestedQuestions, clean] });
    setNewSuggestion('');
  };

  const togglePage = (page: string) => {
    const exists = form.showOnPages.includes(page);
    const next = exists
      ? form.showOnPages.filter((p) => p !== page)
      : [...form.showOnPages, page];
    setForm({ ...form, showOnPages: next.length > 0 ? next : ['/'] });
  };

  const togglePrivateField = (key: string) => {
    const exists = form.privateFields.includes(key);
    const next = exists
      ? form.privateFields.filter((f) => f !== key)
      : [...form.privateFields, key];
    setForm({ ...form, privateFields: next });
  };

  const toggleProvider = (provider: AiProviderName) => {
    const exists = form.modelRouting.providers.includes(provider);
    const next = exists
      ? form.modelRouting.providers.filter((p) => p !== provider)
      : [...form.modelRouting.providers, provider];
    if (next.length === 0) return;
    setForm({
      ...form,
      modelRouting: { ...form.modelRouting, providers: next },
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await apiClient.put<ChatbotSettingsData>(API_ROUTES.ADMIN_CHATS_SETTINGS, form);
      setForm(res.data);
      await mutate(res.data, false);
      toast({ title: 'Chatbot settings saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Unable to save settings',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status & Emergency Kill Switch */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <Switch
            checked={form.enabled}
            onChange={(enabled) => setForm({ ...form, enabled })}
            label="Enable Portfolio Chatbot"
            description="Show the floating chat widget on public pages."
            disabled={isSaving}
          />
          <div className="rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)]/50 px-4 py-2.5">
            <Switch
              checked={form.killSwitch}
              onChange={(killSwitch) => setForm({ ...form, killSwitch })}
              label="Emergency Kill Switch"
              description="Immediately shuts off widget & streaming API."
              disabled={isSaving}
            />
          </div>
        </div>
        {form.killSwitch ? (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--status-danger)]">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            <span>Kill switch is ON — public chat endpoints will reject all new sessions and messages once saved.</span>
          </div>
        ) : null}
      </Card>

      {/* Identity, Persona & Replies */}
      <Card className="space-y-4 p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Identity &amp; Persona</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Bot Display Name" required>
            <Input
              value={form.botName}
              onChange={(e) => setForm({ ...form, botName: e.target.value })}
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Tone">
            <Select
              value={form.tone}
              onChange={(e) => setForm({ ...form, tone: e.target.value })}
              disabled={isSaving}
              options={CHAT_TONE_OPTIONS.map((t) => ({ value: t.value, label: t.label }))}
            />
          </FormField>
          <FormField label="Avatar Image URL (optional)">
            <Input
              value={form.avatar}
              onChange={(e) => setForm({ ...form, avatar: e.target.value })}
              disabled={isSaving}
              placeholder="https://res.cloudinary.com/..."
            />
          </FormField>
          <FormField label="Working Hours / Response Note">
            <Input
              value={form.workingHoursNote}
              onChange={(e) => setForm({ ...form, workingHoursNote: e.target.value })}
              disabled={isSaving}
            />
          </FormField>
        </div>
        <FormField label="Persona Instructions" required>
          <Textarea
            rows={3}
            value={form.persona}
            onChange={(e) => setForm({ ...form, persona: e.target.value })}
            disabled={isSaving}
          />
        </FormField>
        <FormField label="Welcome Message" required>
          <Textarea
            rows={2}
            value={form.welcomeMessage}
            onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
            disabled={isSaving}
          />
        </FormField>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Off-topic Redirect Reply">
            <Textarea
              rows={2}
              value={form.offTopicReply}
              onChange={(e) => setForm({ ...form, offTopicReply: e.target.value })}
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Fallback Error Reply">
            <Textarea
              rows={2}
              value={form.fallbackReply}
              onChange={(e) => setForm({ ...form, fallbackReply: e.target.value })}
              disabled={isSaving}
            />
          </FormField>
        </div>
      </Card>

      {/* Suggested Questions (drag & keyboard reorder) */}
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Suggested Starter Questions ({form.suggestedQuestions.length}/8)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Drag handles or use arrow buttons to reorder starter prompts in the chat widget.
          </p>
        </div>

        <div className="space-y-2">
          {form.suggestedQuestions.map((q, idx) => (
            <div
              key={`${q}-${idx}`}
              draggable
              onDragStart={() => handleDragStart(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(e, idx)}
              className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
            >
              <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--text-muted)]" />
              <Input
                value={q}
                onChange={(e) => {
                  const next = [...form.suggestedQuestions];
                  next[idx] = e.target.value;
                  setForm({ ...form, suggestedQuestions: next });
                }}
                disabled={isSaving}
                className="flex-1"
              />
              <button
                type="button"
                aria-label="Move up"
                disabled={idx === 0 || isSaving}
                onClick={() => moveSuggestion(idx, idx - 1)}
                className="inline-flex h-10 w-10 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={idx === form.suggestedQuestions.length - 1 || isSaving}
                onClick={() => moveSuggestion(idx, idx + 1)}
                className="inline-flex h-10 w-10 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Remove suggestion"
                disabled={isSaving}
                onClick={() =>
                  setForm({
                    ...form,
                    suggestedQuestions: form.suggestedQuestions.filter((_, i) => i !== idx),
                  })
                }
                className="inline-flex h-10 w-10 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <Input
            value={newSuggestion}
            onChange={(e) => setNewSuggestion(e.target.value)}
            placeholder="Add a suggested starter question..."
            disabled={isSaving || form.suggestedQuestions.length >= 8}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={addSuggestion}
            disabled={!newSuggestion.trim() || form.suggestedQuestions.length >= 8}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add
          </Button>
        </div>
      </Card>

      {/* Guardrails, Private Fields & Pages */}
      <Card className="space-y-4 p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Guardrails, Privacy Stripping &amp; Display
        </h2>
        <FormField label="Blocked Topics">
          <TagInput
            value={form.blockedTopics}
            onChange={(blockedTopics) => setForm({ ...form, blockedTopics })}
            maxTags={30}
            disabled={isSaving}
          />
        </FormField>

        <div>
          <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            Private Fields Stripped Before Context &amp; LLM
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {CHAT_PRIVATE_FIELD_PRESETS.map((preset) => {
              const checked = form.privateFields.includes(preset.key);
              return (
                <label
                  key={preset.key}
                  className="flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isSaving}
                    onChange={() => togglePrivateField(preset.key)}
                    className="h-4 w-4 accent-[var(--accent-teal)]"
                  />
                  <span className="truncate">{preset.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Show Widget On Pages
            </div>
            <div className="flex flex-wrap gap-2">
              {CHAT_PAGE_OPTIONS.map((p) => {
                const checked = form.showOnPages.includes(p.value);
                return (
                  <label
                    key={p.value}
                    className="flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 text-xs text-[var(--text-secondary)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isSaving}
                      onChange={() => togglePage(p.value)}
                      className="h-4 w-4 accent-[var(--accent-teal)]"
                    />
                    <span>{p.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <FormField label="Launcher Tooltip Delay (seconds)">
            <Input
              type="number"
              min={0}
              max={60}
              value={form.launcherDelaySeconds}
              onChange={(e) =>
                setForm({ ...form, launcherDelaySeconds: Number(e.target.value) || 0 })
              }
              disabled={isSaving}
            />
          </FormField>
        </div>
      </Card>

      {/* Rate Limits, Retention, Consent, Model Routing & Alerts */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Limits, Retention, AI Routing &amp; Alerts
          </h2>
          <Link
            href={ADMIN_ROUTES.AI}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline"
          >
            <span>Open global AI routing (/admin/ai)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Rate Limit / Minute">
            <Input
              type="number"
              min={1}
              max={60}
              value={form.rateLimit.perMinute}
              onChange={(e) =>
                setForm({
                  ...form,
                  rateLimit: { ...form.rateLimit, perMinute: Number(e.target.value) || 1 },
                })
              }
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Rate Limit / Hour">
            <Input
              type="number"
              min={5}
              max={500}
              value={form.rateLimit.perHour}
              onChange={(e) =>
                setForm({
                  ...form,
                  rateLimit: { ...form.rateLimit, perHour: Number(e.target.value) || 5 },
                })
              }
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Daily AI Turn Budget">
            <Input
              type="number"
              min={50}
              max={100000}
              value={form.dailyAiBudget}
              onChange={(e) => setForm({ ...form, dailyAiBudget: Number(e.target.value) || 50 })}
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Max Message Length (chars)">
            <Input
              type="number"
              min={100}
              max={2000}
              value={form.maxMessageChars}
              onChange={(e) =>
                setForm({ ...form, maxMessageChars: Number(e.target.value) || 500 })
              }
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Max Turns / Conversation">
            <Input
              type="number"
              min={5}
              max={100}
              value={form.maxTurnsPerConversation}
              onChange={(e) =>
                setForm({ ...form, maxTurnsPerConversation: Number(e.target.value) || 30 })
              }
              disabled={isSaving}
            />
          </FormField>
          <FormField label="Retention Period (days)">
            <Input
              type="number"
              min={7}
              max={365}
              value={form.retentionDays}
              onChange={(e) => setForm({ ...form, retentionDays: Number(e.target.value) || 90 })}
              disabled={isSaving}
            />
          </FormField>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Model Override for Chatbot Task">
            <Input
              value={form.modelRouting.modelOverride}
              onChange={(e) =>
                setForm({
                  ...form,
                  modelRouting: { ...form.modelRouting, modelOverride: e.target.value },
                })
              }
              disabled={isSaving}
            />
          </FormField>
          <div>
            <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Provider Fallback Order
            </div>
            <div className="flex flex-wrap gap-2">
              {AI_PROVIDERS.map((prov) => (
                <label
                  key={prov}
                  className="flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 text-xs uppercase text-[var(--text-secondary)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form.modelRouting.providers.includes(prov)}
                    disabled={isSaving}
                    onChange={() => toggleProvider(prov)}
                    className="h-4 w-4 accent-[var(--accent-teal)]"
                  />
                  <span>{prov}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Switch
            checked={form.requireConsent}
            onChange={(requireConsent) => setForm({ ...form, requireConsent })}
            label="Require Consent Notice"
            description="Display privacy consent notice before storing transcripts."
            disabled={isSaving}
          />
          <FormField label="Consent Notice Copy">
            <Input
              value={form.consentText}
              onChange={(e) => setForm({ ...form, consentText: e.target.value })}
              disabled={isSaving}
            />
          </FormField>
        </div>

        <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
          <Switch
            checked={form.emailNotifications.onQuery}
            onChange={(onQuery) =>
              setForm({
                ...form,
                emailNotifications: { ...form.emailNotifications, onQuery },
              })
            }
            label="Email on chat query"
            disabled={isSaving}
          />
          <Switch
            checked={form.emailNotifications.onFlagged}
            onChange={(onFlagged) =>
              setForm({
                ...form,
                emailNotifications: { ...form.emailNotifications, onFlagged },
              })
            }
            label="Email on flagged chat"
            disabled={isSaving}
          />
          <Switch
            checked={form.emailNotifications.onBudgetWarning}
            onChange={(onBudgetWarning) =>
              setForm({
                ...form,
                emailNotifications: { ...form.emailNotifications, onBudgetWarning },
              })
            }
            label="Email at 85% AI budget"
            disabled={isSaving}
          />
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="button"
            variant="primary"
            isLoading={isSaving}
            onClick={() => void handleSave()}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Chatbot Settings
          </Button>
        </div>
      </Card>
    </div>
  );
}
