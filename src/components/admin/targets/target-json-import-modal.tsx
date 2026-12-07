'use client';

import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  FileUp,
  Info,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  Modal,
  Textarea,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import type { TargetBulkImportResult } from '@/types/linkedin';

export interface TargetJsonImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

const SAMPLE_TARGETS_JSON = [
  {
    company: 'Anthropic',
    website: 'https://www.anthropic.com',
    linkedinUrl: 'https://www.linkedin.com/company/anthropicresearch',
    careersUrl: 'https://www.anthropic.com/careers',
    rolesOfInterest: ['Member of Technical Staff', 'AI Systems Engineer'],
    techStack: ['Python', 'TypeScript', 'Next.js', 'LLM Evaluation'],
    priority: 'high',
    status: 'watching',
    notes: 'Highlight multi-agent evaluation workflows and tool-use reliability.',
    contacts: [
      {
        name: 'Hiring Team',
        role: 'Engineering Recruiting',
        linkedinUrl: 'https://www.linkedin.com/company/anthropicresearch/people/',
        note: 'Share production RAG / agentic benchmark notes.',
      },
    ],
    rssFeeds: ['https://www.anthropic.com/news/rss.xml'],
  },
  {
    company: 'Linear',
    website: 'https://linear.app',
    linkedinUrl: 'https://www.linkedin.com/company/linearapp',
    careersUrl: 'https://linear.app/careers',
    rolesOfInterest: ['Senior Product Engineer', 'Full Stack Engineer'],
    techStack: ['TypeScript', 'React', 'Node.js', 'Sync Engine'],
    priority: 'medium',
    status: 'applied',
    notes: 'Focus on crisp UI latency, local-first sync patterns, and keyboard-first UX.',
    contacts: [],
    rssFeeds: ['https://linear.app/rss/changelog.xml'],
  },
];

const SAMPLE_JSON_STRING = JSON.stringify(SAMPLE_TARGETS_JSON, null, 2);

const FIELD_GUIDE = [
  { field: 'company', detail: 'Required string (2–120 chars). Target company name.' },
  { field: 'priority', detail: '"high" | "medium" | "low" (default "medium").' },
  { field: 'status', detail: '"watching" | "applied" | "interviewing" | "referred" (default "watching").' },
  { field: 'website / linkedinUrl / careersUrl', detail: 'Optional public https:// URLs.' },
  { field: 'rolesOfInterest / techStack', detail: 'Optional arrays of strings (e.g. ["TypeScript", "Python"]).' },
  { field: 'rssFeeds', detail: 'Optional array of up to 5 public https:// RSS/Atom URLs.' },
  { field: 'contacts', detail: 'Optional array of { name, role, linkedinUrl, note }.' },
  { field: 'notes', detail: 'Optional strategy & research notes (max 4000 chars).' },
];

export function TargetJsonImportModal({
  open,
  onClose,
  onImported,
}: TargetJsonImportModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState(SAMPLE_JSON_STRING);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [copiedSample, setCopiedSample] = useState(false);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<TargetBulkImportResult | null>(null);

  const parsedPreview = useMemo(() => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      return { items: null as unknown[] | null, error: 'Paste a JSON array of target companies.' };
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return { items: parsed, error: parsed.length === 0 ? 'Array is empty.' : null };
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.items)) {
          return {
            items: obj.items,
            error: obj.items.length === 0 ? 'items array is empty.' : null,
          };
        }
        return { items: [parsed], error: null };
      }
      return {
        items: null,
        error: 'Root JSON must be an array ([{...}, {...}]) or { "items": [...] }.',
      };
    } catch (err) {
      return {
        items: null,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }, [rawJson]);

  const handleLoadSample = () => {
    setRawJson(SAMPLE_JSON_STRING);
    setResult(null);
    toast.info('Loaded sample JSON template with 2 target companies');
  };

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_JSON_STRING);
      setCopiedSample(true);
      toast.success('Sample JSON copied to clipboard');
      window.setTimeout(() => setCopiedSample(false), 1800);
    } catch {
      toast.error('Clipboard access blocked');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    setResult(null);
  };

  const handleRun = async (dryRun: boolean) => {
    if (!parsedPreview.items) {
      toast.error(parsedPreview.error || 'Fix JSON syntax errors first.');
      return;
    }

    if (dryRun) setChecking(true);
    else setImporting(true);

    try {
      const res = await http.post<TargetBulkImportResult>(API_ROUTES.ADMIN_TARGETS_IMPORT, {
        items: parsedPreview.items,
        skipDuplicates,
        dryRun,
      });
      setResult(res.data);

      if (res.data.errors.length > 0) {
        toast.error(
          `${res.data.errors.length} row(s) failed validation. Fix them and retry.`,
        );
        return;
      }

      if (dryRun) {
        toast.success(
          `Validation passed: ${res.data.validCount} ready, ${res.data.skippedDuplicates} duplicate(s) skipped.`,
        );
        return;
      }

      if (res.data.createdCount > 0) {
        toast.success(
          `Added ${res.data.createdCount} target compan${res.data.createdCount === 1 ? 'y' : 'ies'}` +
            (res.data.skippedDuplicates > 0
              ? ` (${res.data.skippedDuplicates} duplicate skipped)`
              : ''),
        );
        onImported();
        onClose();
      } else {
        toast.info('All submitted companies already exist in your pipeline.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to import target companies');
    } finally {
      setChecking(false);
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Target Companies (Bulk JSON)"
      description="Paste or upload a JSON array to validate and insert multiple target companies in one go."
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={checking || importing}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={checking}
            disabled={Boolean(parsedPreview.error) || importing}
            onClick={() => void handleRun(true)}
          >
            Validate JSON
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={importing}
            disabled={Boolean(parsedPreview.error) || checking}
            onClick={() => void handleRun(false)}
          >
            Import {parsedPreview.items ? `${parsedPreview.items.length} ` : ''}Compan
            {parsedPreview.items?.length === 1 ? 'y' : 'ies'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              onClick={handleLoadSample}
              leftIcon={<FileJson className="h-3.5 w-3.5" />}
            >
              Load Sample JSON
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void handleCopySample()}
              leftIcon={
                copiedSample ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
              }
            >
              {copiedSample ? 'Copied Sample' : 'Copy Sample JSON'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<FileUp className="h-3.5 w-3.5" />}
            >
              Upload .json File
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </div>

          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {parsedPreview.error ? (
              <span className="text-[var(--status-danger)]">{parsedPreview.error}</span>
            ) : (
              <span className="text-[var(--accent-teal)]">
                Detected {parsedPreview.items?.length ?? 0} target compan
                {parsedPreview.items?.length === 1 ? 'y' : 'ies'}
              </span>
            )}
          </span>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
          <p className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Info className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
            JSON Field Reference
          </p>
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {FIELD_GUIDE.map((item) => (
              <p key={item.field} className="text-[11px] text-[var(--text-secondary)]">
                <code className="font-semibold text-[var(--text-primary)]">{item.field}</code>:{' '}
                {item.detail}
              </p>
            ))}
          </div>
        </div>

        <Textarea
          rows={13}
          value={rawJson}
          onChange={(e) => {
            setRawJson(e.target.value);
            setResult(null);
          }}
          spellCheck={false}
          placeholder='[ { "company": "Vercel", "priority": "high", "status": "watching" } ]'
          className="font-mono text-xs"
        />

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={skipDuplicates}
            onChange={(e) => setSkipDuplicates(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-teal)]"
          />
          <span>Skip companies already present in Target Pipeline (matched by company name)</span>
        </label>

        {result && (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {result.errors.length === 0 ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[var(--status-danger)]" />
              )}
              <span className="font-semibold text-[var(--text-primary)]">
                {result.validCount} valid · {result.invalidCount} invalid ·{' '}
                {result.skippedDuplicates} duplicate skipped
              </span>
            </div>

            {result.errors.length > 0 && (
              <ul className="max-h-36 space-y-1 overflow-y-auto text-[11px] text-[var(--status-danger)]">
                {result.errors.map((err) => (
                  <li key={`${err.rowIndex}-${err.company}`}>
                    Row {err.rowIndex} ({err.company}): {err.issues.join('; ')}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
