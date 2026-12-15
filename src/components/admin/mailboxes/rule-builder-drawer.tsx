'use client';

import { useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  Drawer,
  FormField,
  Input,
  Select,
  Switch,
  TagInput,
} from '@/components/ui';
import {
  CLEANUP_RULE_PRESETS,
  MAILBOX_CATEGORIES,
  MAILBOX_HARD_CAP_MAX,
  type CleanupAction,
  type MailboxCategory,
} from '@/constants/mailboxes';
import { buildGmailQueryFromRule, describeCleanupRule } from '@/lib/mailboxes/rules';
import { cn } from '@/lib/utils';
import type {
  CleanupRuleCreateInput,
  CleanupRuleRecord,
  MailboxAccountRecord,
} from '@/types/mailboxes';

export interface RuleBuilderDrawerProps {
  open: boolean;
  onClose: () => void;
  accounts: MailboxAccountRecord[];
  editingRule: CleanupRuleRecord | null;
  prefillSender?: string | null;
  initialPresetId?: string | null;
  onSave: (input: CleanupRuleCreateInput, editingId?: string) => Promise<void>;
}

function buildDefaultDraft(prefillSender?: string | null): CleanupRuleCreateInput {
  const senderDomain = prefillSender?.includes('@') ? prefillSender.split('@')[1] : '';
  return {
    name: prefillSender ? `Clean emails from ${prefillSender}` : '',
    accountIds: [],
    allAccounts: true,
    enabled: true,
    action: 'trash',
    maxPerRun: 50,
    dryRun: true,
    conditions: {
      fromContains: prefillSender ? [prefillSender] : [],
      fromDomains: senderDomain ? [senderDomain] : [],
      subjectContains: [],
      categories: [],
      hasLabel: [],
      olderThanDays: 30,
      unreadOnly: false,
      excludeStarred: true,
      excludeImportant: true,
      excludeSenders: [],
    },
  };
}

export function RuleBuilderDrawer({
  open,
  onClose,
  accounts,
  editingRule,
  prefillSender,
  initialPresetId,
  onSave,
}: RuleBuilderDrawerProps) {
  const [draft, setDraft] = useState<CleanupRuleCreateInput>(() => buildDefaultDraft(prefillSender));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingRule) {
      setDraft({
        name: editingRule.name,
        accountIds: editingRule.accountIds,
        allAccounts: editingRule.allAccounts,
        enabled: editingRule.enabled,
        action: editingRule.action,
        maxPerRun: editingRule.maxPerRun,
        dryRun: editingRule.dryRun,
        conditions: { ...editingRule.conditions },
      });
    } else if (initialPresetId) {
      const preset = CLEANUP_RULE_PRESETS.find((p) => p.id === initialPresetId);
      if (preset) {
        setDraft({
          ...buildDefaultDraft(prefillSender),
          name: preset.rule.name,
          action: preset.rule.action,
          maxPerRun: preset.rule.maxPerRun,
          dryRun: preset.rule.dryRun,
          conditions: { ...preset.rule.conditions },
        });
      } else {
        setDraft(buildDefaultDraft(prefillSender));
      }
    } else {
      setDraft(buildDefaultDraft(prefillSender));
    }
  }, [open, editingRule, prefillSender, initialPresetId]);

  const plainSummary = useMemo(
    () =>
      describeCleanupRule({
        action: draft.action,
        maxPerRun: draft.maxPerRun,
        dryRun: draft.dryRun,
        conditions: draft.conditions,
      }),
    [draft],
  );

  const compiledQuery = useMemo(
    () => buildGmailQueryFromRule(draft.conditions),
    [draft.conditions],
  );

  const anyPermanentDeleteAccount = accounts.some((a) => a.permanentDeleteGranted);

  const toggleCategory = (cat: MailboxCategory) => {
    setDraft((prev) => {
      const exists = prev.conditions.categories.includes(cat);
      const next = exists
        ? prev.conditions.categories.filter((c) => c !== cat)
        : [...prev.conditions.categories, cat];
      return { ...prev, conditions: { ...prev.conditions, categories: next } };
    });
  };

  const toggleAccount = (accountId: string) => {
    setDraft((prev) => {
      const exists = prev.accountIds.includes(accountId);
      const next = exists
        ? prev.accountIds.filter((id) => id !== accountId)
        : [...prev.accountIds, accountId];
      return { ...prev, accountIds: next };
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = CLEANUP_RULE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      name: preset.rule.name,
      action: preset.rule.action,
      maxPerRun: preset.rule.maxPerRun,
      dryRun: preset.rule.dryRun,
      conditions: { ...preset.rule.conditions },
    }));
  };

  const handleSubmit = async () => {
    if (draft.name.trim().length < 2) {
      setErrorMsg('Please enter a rule name (at least 2 characters).');
      return;
    }
    if (!draft.allAccounts && draft.accountIds.length === 0) {
      setErrorMsg('Select at least one account or apply the rule to all connected accounts.');
      return;
    }
    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onSave(draft, editingRule?.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save cleanup rule.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="xl"
      title={editingRule ? `Edit Rule: ${editingRule.name}` : 'Create Cleanup Rule'}
      description="Every new rule is forced to run in dry-run mode on its first execution so you can verify matches safely."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" isLoading={isSaving} onClick={handleSubmit}>
            {editingRule ? 'Save Changes' : 'Create Rule'}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {!editingRule && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
              Quick Presets
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CLEANUP_RULE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-left transition-colors hover:border-[var(--border-accent)] cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{preset.label}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {preset.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-solid)]">
            <ShieldCheck className="h-4 w-4" />
            Plain-Language Rule Summary
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-primary)]">{plainSummary}</p>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            Gmail query: {compiledQuery || '(matches all non-excluded messages)'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]">
            {errorMsg}
          </div>
        )}

        <FormField label="Rule Name" htmlFor="rule-name" required>
          <Input
            id="rule-name"
            value={draft.name}
            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g., Promotions older than 30 days"
            disabled={isSaving}
          />
        </FormField>

        <div className="space-y-2.5">
          <Switch
            id="rule-all-accounts"
            checked={draft.allAccounts}
            onChange={(checked) => setDraft((p) => ({ ...p, allAccounts: checked }))}
            label="Apply to all connected Gmail accounts"
            description="Disable to target specific mailboxes only."
          />
          {!draft.allAccounts && accounts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {accounts.map((acc) => {
                const selected = draft.accountIds.includes(acc.id);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => toggleAccount(acc.id)}
                    className={cn(
                      'min-h-9 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                    )}
                  >
                    {acc.email}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Older than (days)" htmlFor="rule-older-days" hint="0 disables age filter">
            <Input
              id="rule-older-days"
              type="number"
              min={0}
              max={3650}
              value={draft.conditions.olderThanDays}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  conditions: { ...p.conditions, olderThanDays: Math.max(0, Number(e.target.value) || 0) },
                }))
              }
            />
          </FormField>

          <FormField
            label="Max messages per run"
            htmlFor="rule-max-per-run"
            hint={`Hard capped by global settings (max ${MAILBOX_HARD_CAP_MAX})`}
          >
            <Input
              id="rule-max-per-run"
              type="number"
              min={1}
              max={MAILBOX_HARD_CAP_MAX}
              value={draft.maxPerRun}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxPerRun: Math.max(1, Math.min(MAILBOX_HARD_CAP_MAX, Number(e.target.value) || 1)),
                }))
              }
            />
          </FormField>
        </div>

        <FormField label="Gmail Categories">
          <div className="flex flex-wrap gap-2">
            {MAILBOX_CATEGORIES.map((cat) => {
              const active = draft.conditions.categories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={cn(
                    'min-h-9 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer',
                    active
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </FormField>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Sender Emails &amp; Matching Conditions
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Add one or more sender emails (paste comma/newline lists) to trash all matching messages.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft((p) => ({
                  ...p,
                  action: 'trash',
                  dryRun: false,
                  maxPerRun: Math.max(p.maxPerRun, 100),
                  conditions: {
                    ...p.conditions,
                    olderThanDays: 0,
                    unreadOnly: false,
                    categories: [],
                  },
                }))
              }
              className="rounded-full border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-solid)] hover:brightness-110 cursor-pointer"
            >
              Match ALL messages (any age, read &amp; unread)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Target sender emails / keywords"
              hint="Matches every email from these addresses (paste lists separated by comma/newline)"
            >
              <TagInput
                value={draft.conditions.fromContains}
                maxTags={30}
                onChange={(next) =>
                  setDraft((p) => ({ ...p, conditions: { ...p.conditions, fromContains: next } }))
                }
                placeholder="e.g., promo@brand.com, digest@news.io"
              />
            </FormField>

            <FormField label="From domains" hint="Domain suffixes (e.g., substack.com)">
              <TagInput
                value={draft.conditions.fromDomains}
                maxTags={40}
                onChange={(next) =>
                  setDraft((p) => ({ ...p, conditions: { ...p.conditions, fromDomains: next } }))
                }
                placeholder="e.g., github.com"
              />
            </FormField>

            <FormField label="Subject contains">
              <TagInput
                value={draft.conditions.subjectContains}
                maxTags={30}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    conditions: { ...p.conditions, subjectContains: next },
                  }))
                }
                placeholder="e.g., digest, weekly"
              />
            </FormField>

            <FormField label="Has Gmail label">
              <TagInput
                value={draft.conditions.hasLabel}
                maxTags={20}
                onChange={(next) =>
                  setDraft((p) => ({ ...p, conditions: { ...p.conditions, hasLabel: next } }))
                }
                placeholder="e.g., Newsletters"
              />
            </FormField>
          </div>
        </div>

        <FormField
          label="Protected Allow-List Senders (Always Wins)"
          hint="Emails or domains listed here are NEVER touched by this rule."
        >
          <TagInput
            value={draft.conditions.excludeSenders}
            maxTags={100}
            onChange={(next) =>
              setDraft((p) => ({ ...p, conditions: { ...p.conditions, excludeSenders: next } }))
            }
            placeholder="e.g., billing@stripe.com, bank.com"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 sm:grid-cols-2">
          <Switch
            id="rule-unread-only"
            checked={draft.conditions.unreadOnly}
            onChange={(checked) =>
              setDraft((p) => ({ ...p, conditions: { ...p.conditions, unreadOnly: checked } }))
            }
            label="Unread messages only"
          />
          <Switch
            id="rule-exclude-starred"
            checked={draft.conditions.excludeStarred}
            onChange={(checked) =>
              setDraft((p) => ({ ...p, conditions: { ...p.conditions, excludeStarred: checked } }))
            }
            label="Exclude starred (recommended)"
          />
          <Switch
            id="rule-exclude-important"
            checked={draft.conditions.excludeImportant}
            onChange={(checked) =>
              setDraft((p) => ({
                ...p,
                conditions: { ...p.conditions, excludeImportant: checked },
              }))
            }
            label="Exclude important (recommended)"
          />
          <Switch
            id="rule-dry-run"
            checked={draft.dryRun}
            onChange={(checked) => setDraft((p) => ({ ...p, dryRun: checked }))}
            label="Dry-run mode (log only)"
          />
        </div>

        <FormField label="Cleanup Action" htmlFor="rule-action">
          <Select
            id="rule-action"
            value={draft.action}
            onChange={(e) => setDraft((p) => ({ ...p, action: e.target.value as CleanupAction }))}
            options={[
              { value: 'trash', label: 'Move to Trash (reversible for 30 days — recommended)' },
              { value: 'delete', label: 'Permanent Delete (irreversible — requires mail.google.com scope)' },
            ]}
          />
          {draft.action === 'delete' && (
            <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {anyPermanentDeleteAccount
                  ? 'Permanent Delete skips accounts without the https://mail.google.com/ opt-in scope and cannot be undone.'
                  : 'No connected account currently has the https://mail.google.com/ opt-in scope. This rule will safely skip permanent deletion until opted in.'}
              </span>
            </div>
          )}
        </FormField>

        {!editingRule && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Badge variant="accent">
              Safety Rail
            </Badge>
            <span>The first run of every new rule is automatically enforced as a dry-run.</span>
          </div>
        )}
      </div>
    </Drawer>
  );
}
