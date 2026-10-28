'use client';

import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  XCircle,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { AtsCheckReport } from '@/types/resume';

export interface AtsCheckPanelProps {
  report: AtsCheckReport | null;
  pageLimit: 1 | 2;
  isLoading?: boolean;
}

export function AtsCheckPanel({ report, pageLimit, isLoading = false }: AtsCheckPanelProps) {
  if (!report) {
    return (
      <Card className="space-y-2 border-dashed">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <FileCheck2 className="h-4 w-4 text-[var(--accent-solid)]" />
          <span>ATS Compliance Check (Real PDF Extraction)</span>
        </div>
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          {isLoading
            ? 'Rendering PDF and extracting text stream to verify ATS parseability...'
            : 'Click "Render PDF & Run ATS Check" or "Generate & Save Version" to extract real text from the generated PDF and verify heading recognition, text selectability, layout retention, and keyword coverage.'}
        </p>
      </Card>
    );
  }

  const scoreTone =
    report.score >= 85
      ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
      : report.score >= 65
        ? 'border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
        : 'border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] text-[var(--status-danger)]';

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[var(--accent-solid)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              ATS Verification Report (Extracted PDF Text)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Verified directly from the rendered PDF binary stream — not estimated from HTML.
          </p>
        </div>

        <div
          className={cn(
            'flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold',
            scoreTone,
          )}
        >
          <span className="tabular-numerals text-base">{report.score}</span>
          <span>/ 100 ATS Score</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">Extracted Words</p>
          <p className="tabular-numerals mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {report.extractedWordCount}
          </p>
          <p className="tabular-numerals text-[10px] text-[var(--text-muted)]">
            {report.extractedCharacterCount} chars
          </p>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">Layout Retention</p>
          <p className="tabular-numerals mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {report.layoutRetentionPct}%
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">Single-column stream</p>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">Keyword Coverage</p>
          <p className="tabular-numerals mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {report.keywordCoveragePct}%
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">Matched terms in PDF</p>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">Pages vs Limit</p>
          <p className="tabular-numerals mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {report.estimatedPages} / {pageLimit}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">
            {report.estimatedPages <= pageLimit ? 'Within limit' : 'Exceeds target'}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Detected Standard Headings
        </p>
        <div className="flex flex-wrap gap-1.5">
          {report.detectedHeadings.map((heading) => (
            <Badge key={heading} variant="success">
              {heading}
            </Badge>
          ))}
          {report.missingExpectedHeadings.map((heading) => (
            <Badge key={heading} variant="warning">
              Missing: {heading}
            </Badge>
          ))}
        </div>
      </div>

      <ul className="space-y-2">
        {report.checks.map((check) => {
          const Icon =
            check.status === 'pass'
              ? CheckCircle2
              : check.status === 'warn'
                ? AlertTriangle
                : XCircle;
          const iconClass =
            check.status === 'pass'
              ? 'text-[var(--status-success)]'
              : check.status === 'warn'
                ? 'text-[var(--status-warning)]'
                : 'text-[var(--status-danger)]';

          return (
            <li
              key={check.id}
              className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{check.label}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{check.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
