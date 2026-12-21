'use client';

import { useMemo } from 'react';
import { AlertCircle, CheckCircle2, FileCode2, Sparkles, Wand2 } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import type { SectionConfig } from '@/types/section';

export interface JsonEditorTabProps {
  config: SectionConfig;
  rawJson: string;
  onRawJsonChange: (text: string) => void;
  onApplyToForm: (parsed: Record<string, unknown>) => void;
  disabled?: boolean;
}

interface ValidationLineError {
  line: number | null;
  path: string;
  message: string;
}

function findLineForKey(jsonText: string, pathKey: string): number | null {
  if (!pathKey || pathKey === 'root') return null;
  const leaf = pathKey.split('.').pop();
  if (!leaf) return null;
  const lines = jsonText.split('\n');
  const pattern = new RegExp(`"${leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`);
  for (let i = 0; i < lines.length; i += 1) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return null;
}

function parseSyntaxLine(jsonText: string, message: string): number | null {
  const posMatch = message.match(/position\s+(\d+)/i);
  if (!posMatch) return null;
  const pos = Number(posMatch[1]);
  if (!Number.isFinite(pos)) return null;
  return jsonText.slice(0, pos).split('\n').length;
}

export function JsonEditorTab({
  config,
  rawJson,
  onRawJsonChange,
  onApplyToForm,
  disabled = false,
}: JsonEditorTabProps) {
  const { toast } = useToast();

  const validation = useMemo<{
    parsed: Record<string, unknown> | null;
    syntaxError: { message: string; line: number | null } | null;
    schemaErrors: ValidationLineError[];
  }>(() => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      return {
        parsed: null,
        syntaxError: { message: msg, line: parseSyntaxLine(rawJson, msg) },
        schemaErrors: [],
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        parsed: null,
        syntaxError: { message: 'Root value must be a JSON object', line: 1 },
        schemaErrors: [],
      };
    }

    const record = parsed as Record<string, unknown>;
    const payloadToValidate = { ...record };
    delete payloadToValidate.status;
    delete payloadToValidate.visible;
    delete payloadToValidate.order;

    const checked = config.zodSchema.safeParse(payloadToValidate);
    if (!checked.success) {
      return {
        parsed: record,
        syntaxError: null,
        schemaErrors: checked.error.issues.map((issue) => {
          const path = issue.path.join('.') || 'root';
          return {
            line: findLineForKey(rawJson, path),
            path,
            message: issue.message,
          };
        }),
      };
    }

    return { parsed: record, syntaxError: null, schemaErrors: [] };
  }, [config.zodSchema, rawJson]);

  const lineCount = Math.max(18, rawJson.split('\n').length);

  const handleLoadSample = () => {
    const sample = config.sampleJson[0] ?? {};
    onRawJsonChange(JSON.stringify(sample, null, 2));
    toast({ variant: 'info', title: 'Sample JSON loaded into editor' });
  };

  const handleFormat = () => {
    if (!validation.parsed) {
      toast({ variant: 'error', title: 'Fix JSON syntax before formatting' });
      return;
    }
    onRawJsonChange(JSON.stringify(validation.parsed, null, 2));
    toast({ variant: 'success', title: 'JSON formatted' });
  };

  const handleApply = () => {
    if (!validation.parsed || validation.syntaxError || validation.schemaErrors.length > 0) {
      toast({
        variant: 'error',
        title: 'Cannot apply invalid JSON',
        description: 'Resolve highlighted JSON or schema errors first.',
      });
      return;
    }
    onApplyToForm(validation.parsed);
    toast({ variant: 'success', title: 'JSON applied to form fields' });
  };

  const isValid = !validation.syntaxError && validation.schemaErrors.length === 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          {isValid ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-success)]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Schema valid
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-danger)]">
              <AlertCircle className="h-3.5 w-3.5" />
              {validation.syntaxError
                ? `Syntax error${validation.syntaxError.line ? ` (line ${validation.syntaxError.line})` : ''}`
                : `${validation.schemaErrors.length} schema error(s)`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={handleLoadSample}
            leftIcon={<FileCode2 className="h-3.5 w-3.5" />}
          >
            Load sample
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || Boolean(validation.syntaxError)}
            onClick={handleFormat}
            leftIcon={<Wand2 className="h-3.5 w-3.5" />}
          >
            Format
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={disabled || !isValid}
            onClick={handleApply}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            Apply to form
          </Button>
        </div>
      </div>

      {/* Line-numbered monospace JSON editor */}
      <div className="max-h-[460px] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] focus-within:border-[var(--accent-solid)]">
        <div className="flex min-h-full items-stretch">
          <div
            aria-hidden="true"
            className="select-none border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-3 text-right font-mono text-xs leading-6 text-[var(--text-muted)] tabular-numerals"
          >
            {Array.from({ length: lineCount }, (_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>
          <textarea
            value={rawJson}
            disabled={disabled}
            onChange={(e) => onRawJsonChange(e.target.value)}
            rows={lineCount}
            spellCheck={false}
            aria-label="JSON payload editor"
            className="min-h-[432px] w-full resize-none bg-transparent p-3 font-mono text-xs leading-6 text-[var(--text-primary)] focus:outline-none"
          />
        </div>
      </div>

      {validation.syntaxError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3 text-xs text-[var(--status-danger)]"
        >
          {validation.syntaxError.line ? `Line ${validation.syntaxError.line}: ` : ''}
          {validation.syntaxError.message}
        </div>
      )}

      {validation.schemaErrors.length > 0 && (
        <div
          role="alert"
          className="space-y-1 rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3 text-xs text-[var(--status-danger)]"
        >
          <p className="font-semibold">Schema validation issues:</p>
          <ul className="max-h-36 space-y-1 overflow-y-auto">
            {validation.schemaErrors.map((err, idx) => (
              <li key={`${err.path}-${idx}`} className="tabular-numerals">
                {err.line ? `Line ${err.line} · ` : ''}
                <span className="font-semibold">{err.path}</span>: {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
