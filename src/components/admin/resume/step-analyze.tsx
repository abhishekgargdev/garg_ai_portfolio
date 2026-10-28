'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { JdAnalysisResult } from '@/types/resume';

export interface StepAnalyzeProps {
  analysis: JdAnalysisResult;
  addedEvidenceKeywords: string[];
  onToggleEvidenceKeyword: (keyword: string) => void;
  isGeneratingContent: boolean;
  onBack: () => void;
  onContinue: () => void;
}

export function StepAnalyze({
  analysis,
  addedEvidenceKeywords,
  onToggleEvidenceKeyword,
  isGeneratingContent,
  onBack,
  onContinue,
}: StepAnalyzeProps) {
  const scoreTone =
    analysis.matchScore >= 75
      ? 'text-[var(--status-success)] border-[var(--status-success)]/40 bg-[var(--status-success-bg)]'
      : analysis.matchScore >= 50
        ? 'text-[var(--status-warning)] border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)]'
        : 'text-[var(--status-danger)] border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)]';

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {analysis.extractedRole || 'Job Description Analysis'}
            </h2>
            {analysis.extractedCompany && (
              <Badge variant="accent">{analysis.extractedCompany}</Badge>
            )}
            {analysis.seniority && (
              <Badge variant="neutral">Seniority: {analysis.seniority}</Badge>
            )}
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Match score compares extracted JD requirements strictly against your verified database
            portfolio evidence. Missing skills are shown as honest gaps and will NEVER be invented.
          </p>
        </div>

        <div
          className={cn(
            'flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-2',
            scoreTone,
          )}
        >
          <span className="tabular-numerals text-2xl font-bold">{analysis.matchScore}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider">Match / 100</span>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-success)]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Matched Keywords ({analysis.matchedKeywords.length})</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Directly verified in your portfolio skills and experience.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.matchedKeywords.length === 0 ? (
              <span className="text-xs text-[var(--text-muted)]">No direct matches detected.</span>
            ) : (
              analysis.matchedKeywords.map((kw) => (
                <Badge key={kw} variant="success">
                  {kw}
                </Badge>
              ))
            )}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-solid)]">
            <Lightbulb className="h-4 w-4" />
            <span>Missing — You Have Evidence ({analysis.missingWithEvidence.length})</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Found in your projects or work history but not prominent in your skill headlines. Click
            to include.
          </p>
          <div className="space-y-2">
            {analysis.missingWithEvidence.length === 0 ? (
              <span className="text-xs text-[var(--text-muted)]">
                All evidenced JD terms are already in your core skills.
              </span>
            ) : (
              analysis.missingWithEvidence.map((item) => {
                const isAdded = addedEvidenceKeywords.includes(item.keyword);
                return (
                  <div
                    key={item.keyword}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {item.keyword}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {item.evidenceSource}
                      </p>
                    </div>
                    <Button
                      variant={isAdded ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={isAdded ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      onClick={() => onToggleEvidenceKeyword(item.keyword)}
                    >
                      {isAdded ? 'Added' : 'Include'}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="space-y-3 border-[var(--status-warning)]/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-warning)]">
            <ShieldAlert className="h-4 w-4" />
            <span>Missing Skills — Gaps ({analysis.missingSkills.length})</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Not found in your portfolio data. Displayed for awareness only — strictly excluded from
            AI generation.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.missingSkills.length === 0 ? (
              <span className="text-xs text-[var(--status-success)]">
                Zero major skill gaps detected!
              </span>
            ) : (
              analysis.missingSkills.map((skill) => (
                <Badge key={skill} variant="warning">
                  <AlertTriangle className="h-3 w-3" />
                  {skill}
                </Badge>
              ))
            )}
          </div>
        </Card>
      </div>

      {analysis.responsibilities.length > 0 && (
        <Card className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Extracted Key Responsibilities
          </h3>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            {analysis.responsibilities.map((resp, idx) => (
              <li key={idx}>• {resp}</li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={onBack}>
          Back to Target
        </Button>
        <Button
          variant="primary"
          isLoading={isGeneratingContent}
          rightIcon={<ArrowRight className="h-4 w-4" />}
          onClick={onContinue}
        >
          Auto-Select &amp; Rewrite Bullets for Target
        </Button>
      </div>
    </div>
  );
}
