'use client';

import { useState } from 'react';
import { AlertTriangle, Check, RefreshCw, ShieldCheck, Target, Wand2 } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button, FormField, Input, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { AiSuggestMode, AiSuggestResponse, FieldConfig } from '@/types/section';

const TWEAK_PRESETS = [
  'Make it shorter and tighter',
  'Stronger senior-engineering action verbs',
  'Highlight verified measurable outcomes only',
];

const MODE_OPTIONS: Array<{ id: AiSuggestMode; label: string; description: string }> = [
  {
    id: 'generate',
    label: 'Generate from notes',
    description: 'Draft structured fields from raw notes or resume bullets.',
  },
  {
    id: 'improve',
    label: 'Improve existing',
    description: 'Sharpen action verbs and clarify impact without inventing numbers.',
  },
  {
    id: 'job-target',
    label: 'Generate from job target',
    description: 'Emphasize experience and skills relevant to a target role.',
  },
];

const TARGET_ROLE_PRESETS = [
  'Senior AI / Full Stack Engineer',
  'Staff Full Stack Engineer (Next.js / Node)',
  'Applied LLM Systems Engineer',
  'Principal Product Engineer',
];

export interface AiSuggestTabProps {
  sectionKey: string;
  fields: FieldConfig[];
  currentDraft: Record<string, unknown>;
  onAcceptField: (fieldName: string, value: unknown) => void;
  onAcceptAll: (patch: Record<string, unknown>) => void;
}

export function AiSuggestTab({
  sectionKey,
  fields,
  currentDraft,
  onAcceptField,
  onAcceptAll,
}: AiSuggestTabProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<AiSuggestMode>('generate');
  const [rawText, setRawText] = useState('');
  const [targetRole, setTargetRole] = useState(TARGET_ROLE_PRESETS[0]);
  const [customTweak, setCustomTweak] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiSuggestResponse | null>(null);

  const runSuggestion = async (tweakInstruction?: string) => {
    if (mode === 'generate' && rawText.trim().length < 5) {
      toast({
        variant: 'warning',
        title: 'Add source notes first',
        description: 'Paste rough notes, bullet points, or raw text to generate suggestions.',
      });
      return;
    }
    if (mode === 'job-target' && targetRole.trim().length < 2) {
      toast({
        variant: 'warning',
        title: 'Specify a target role',
        description: 'Pick or type the role you want to tailor this section for.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.post<AiSuggestResponse>(
        API_ROUTES.ADMIN_SECTION_AI_SUGGEST(sectionKey),
        {
          mode,
          rawText: rawText.trim(),
          targetRole: mode === 'job-target' ? targetRole.trim() : undefined,
          currentDraft,
          tweak: tweakInstruction ?? (customTweak.trim() || undefined),
        },
      );
      setResult(res.data);
      toast({
        variant: 'success',
        title: `Generated via ${res.data.provider}`,
        description: `Completed in ${res.data.latencyMs}ms`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'AI Suggest failed',
        description: err instanceof Error ? err.message : 'Unable to generate suggestion',
      });
    } finally {
      setLoading(false);
    }
  };

  const formatValue = (val: unknown): string => {
    if (val === undefined || val === null || val === '') return '(empty — needs your input)';
    if (Array.isArray(val)) {
      return val
        .map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item)))
        .join(', ');
    }
    if (typeof val === 'object') return JSON.stringify(val, null, 2);
    return String(val);
  };

  return (
    <div className="space-y-5">
      {/* Truthfulness Guarantee Notice */}
      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-solid)]" />
        <p>
          <strong className="text-[var(--text-primary)]">Truthfulness guard active:</strong> AI never
          invents metrics, employers, or dates. Unknown numbers return{' '}
          <code className="font-mono text-[11px] text-[var(--text-primary)]">null</code> with a
          &ldquo;needs your input&rdquo; note.
        </p>
      </div>

      {/* 3 Mode Switcher */}
      <div className="grid gap-2 sm:grid-cols-3">
        {MODE_OPTIONS.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={cn(
                'rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer',
                active
                  ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]/60'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
              )}
            >
              <p className="text-xs font-semibold text-[var(--text-primary)]">{opt.label}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                {opt.description}
              </p>
            </button>
          );
        })}
      </div>

      {mode === 'job-target' && (
        <div className="space-y-2">
          <FormField
            label="Target role"
            hint="Select a preset or type the exact role / job description focus."
          >
            <Input
              value={targetRole}
              disabled={loading}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g., Staff AI / Full Stack Engineer"
              leftAdornment={<Target className="h-3.5 w-3.5" />}
            />
          </FormField>
          <div className="flex flex-wrap gap-1.5">
            {TARGET_ROLE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTargetRole(preset)}
                className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}

      <FormField
        label={
          mode === 'generate'
            ? 'Source notes, resume excerpt, or bullet points'
            : 'Optional extra context or constraints'
        }
        hint={
          mode === 'improve'
            ? 'Current form draft will be sent automatically for improvement.'
            : 'Only facts present here or in your current draft will be used.'
        }
      >
        <Textarea
          rows={mode === 'generate' ? 5 : 3}
          value={rawText}
          disabled={loading}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            mode === 'generate'
              ? 'Paste verified career notes, project architecture decisions, or metrics...'
              : 'Optional: paste key requirements from a job description or extra truthful facts...'
          }
        />
      </FormField>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => runSuggestion()}
          isLoading={loading}
          leftIcon={<Wand2 className="h-4 w-4" />}
        >
          {mode === 'improve'
            ? 'Improve Draft'
            : mode === 'job-target'
              ? 'Tailor for Target Role'
              : 'Generate Suggestions'}
        </Button>

        {result &&
          TWEAK_PRESETS.map((preset) => (
            <Button
              key={preset}
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => runSuggestion(preset)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              {preset}
            </Button>
          ))}
      </div>

      {result && (
        <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="text-xs text-[var(--text-muted)] tabular-numerals">
              Provider:{' '}
              <strong className="capitalize text-[var(--text-primary)]">{result.provider}</strong> ·{' '}
              {result.latencyMs}ms · key {result.keyIndex}
            </div>
            <Button
              size="sm"
              onClick={() => {
                // Skip null fields when accepting all so existing verified values aren't overwritten with null
                const nonNullPatch: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(result.suggestion)) {
                  if (v !== null) nonNullPatch[k] = v;
                }
                onAcceptAll(nonNullPatch);
                toast({ variant: 'success', title: 'Applied suggested fields' });
              }}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              Accept All
            </Button>
          </div>

          <div className="space-y-3">
            {fields.map((field) => {
              if (!(field.name in result.suggestion)) return null;
              const currentVal = currentDraft[field.name];
              const suggestedVal = result.suggestion[field.name];
              const note = result.notes?.[field.name];
              const needsInput = suggestedVal === null || Boolean(note);

              return (
                <div
                  key={field.name}
                  className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {field.label}
                      </span>
                      {needsInput && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--status-warning)]">
                          <AlertTriangle className="h-3 w-3" />
                          {note ?? 'needs your input'}
                        </span>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={suggestedVal === null}
                      onClick={() => {
                        onAcceptField(field.name, suggestedVal);
                        toast({ variant: 'success', title: `Accepted "${field.label}"` });
                      }}
                    >
                      Accept field
                    </Button>
                  </div>
                  <div className="grid gap-2 text-xs md:grid-cols-2">
                    <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/60 p-2.5">
                      <p className="mb-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Current
                      </p>
                      <p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">
                        {formatValue(currentVal)}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)]/40 p-2.5">
                      <p className="mb-1 text-[11px] font-medium text-[var(--accent-solid)]">
                        Suggested
                      </p>
                      <p className="whitespace-pre-wrap break-words text-[var(--text-primary)]">
                        {formatValue(suggestedVal)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={customTweak}
              onChange={(e) => setCustomTweak(e.target.value)}
              placeholder="Regenerate with instruction (e.g., emphasize LLM reliability)..."
              className="h-10 flex-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] focus:outline-none"
            />
            <Button
              variant="secondary"
              size="sm"
              isLoading={loading}
              onClick={() => runSuggestion(customTweak)}
            >
              Regenerate
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
