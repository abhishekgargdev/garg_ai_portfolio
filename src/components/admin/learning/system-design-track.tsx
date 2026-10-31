'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Save,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  FormField,
  Textarea,
} from '@/components/ui';
import {
  SYSTEM_DESIGN_STEPS,
  SYSTEM_DESIGN_TRACK,
  type SystemDesignStepKey,
} from '@/constants/learning';
import { cn } from '@/lib/utils';
import type {
  SystemDesignAttemptRecord,
  SystemDesignSubmitInput,
} from '@/types/learning';

export interface SystemDesignTrackProps {
  attempts: SystemDesignAttemptRecord[];
  isSubmitting: boolean;
  onSubmitAttempt: (payload: SystemDesignSubmitInput) => Promise<void>;
}

const EMPTY_ANSWERS: SystemDesignSubmitInput['answers'] = {
  requirements: '',
  estimates: '',
  api: '',
  dataModel: '',
  architecture: '',
  tradeoffs: '',
};

export function SystemDesignTrack({
  attempts,
  isSubmitting,
  onSubmitAttempt,
}: SystemDesignTrackProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(SYSTEM_DESIGN_TRACK[0].slug);
  const [answers, setAnswers] = useState<SystemDesignSubmitInput['answers']>(EMPTY_ANSWERS);

  const attemptBySlug = new Map(attempts.map((a) => [a.problemSlug, a]));
  const activeProblem =
    SYSTEM_DESIGN_TRACK.find((p) => p.slug === selectedSlug) ?? SYSTEM_DESIGN_TRACK[0];
  const activeAttempt = attemptBySlug.get(activeProblem.slug) ?? null;

  useEffect(() => {
    const saved = attempts.find((a) => a.problemSlug === selectedSlug);
    setAnswers(saved ? { ...saved.answers } : { ...EMPTY_ANSWERS });
  }, [selectedSlug, attempts]);

  const updateStep = (key: SystemDesignStepKey, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const reviewedCount = attempts.filter((a) => a.status === 'reviewed').length;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="space-y-3 xl:col-span-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[var(--accent-solid)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                System Design Track (10 Core Systems)
              </h2>
            </div>
            <Badge variant="accent">
              {reviewedCount}/{SYSTEM_DESIGN_TRACK.length}
            </Badge>
          </div>

          <div className="space-y-1.5">
            {SYSTEM_DESIGN_TRACK.map((problem, idx) => {
              const saved = attemptBySlug.get(problem.slug);
              const active = problem.slug === activeProblem.slug;
              return (
                <button
                  key={problem.slug}
                  type="button"
                  onClick={() => setSelectedSlug(problem.slug)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border px-3 py-2.5 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 hover:border-[var(--border-strong)]',
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {idx + 1}. {problem.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {problem.category} · {problem.difficulty} · {problem.estimatedMinutes}m
                    </p>
                  </div>

                  {saved?.review ? (
                    <Badge variant={saved.review.overallScore >= 75 ? 'success' : 'warning'}>
                      {saved.review.overallScore}%
                    </Badge>
                  ) : saved ? (
                    <Badge variant="neutral">Draft</Badge>
                  ) : null}
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="space-y-4 xl:col-span-8">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {activeProblem.title}
                </h3>
                <Badge variant="accent">{activeProblem.difficulty}</Badge>
                <Badge variant="neutral">{activeProblem.estimatedMinutes} min</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeProblem.summary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {activeProblem.focusAreas.map((area) => (
              <Badge key={area} variant="neutral">
                {area}
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              6-Step Guided Design Practice
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                isLoading={isSubmitting}
                leftIcon={<Save className="h-3.5 w-3.5" />}
                onClick={() =>
                  void onSubmitAttempt({
                    problemSlug: activeProblem.slug,
                    answers,
                    requestAiReview: false,
                  })
                }
              >
                Save Draft
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() =>
                  void onSubmitAttempt({
                    problemSlug: activeProblem.slug,
                    answers,
                    requestAiReview: true,
                  })
                }
              >
                Submit for AI Staff Review
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            {SYSTEM_DESIGN_STEPS.map((stepDef) => {
              const stepFeedback = activeAttempt?.review?.stepFeedback.find(
                (sf) => sf.stepKey === stepDef.key,
              );
              return (
                <div key={stepDef.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {stepDef.label}
                    </span>
                    {stepFeedback && (
                      <Badge variant={stepFeedback.score >= 75 ? 'success' : 'warning'}>
                        {stepFeedback.score}/100
                      </Badge>
                    )}
                  </div>
                  <FormField label={stepDef.label} htmlFor={`sd-${stepDef.key}`}>
                    <Textarea
                      id={`sd-${stepDef.key}`}
                      rows={3}
                      value={answers[stepDef.key]}
                      onChange={(e) => updateStep(stepDef.key, e.target.value)}
                      placeholder={stepDef.placeholder}
                    />
                  </FormField>
                  {stepFeedback && (
                    <p className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-2 text-xs text-[var(--text-secondary)]">
                      <strong className="text-[var(--accent-solid)]">Reviewer Note: </strong>
                      {stepFeedback.feedback}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {activeAttempt?.review && (
          <Card className="space-y-4 border-[var(--border-accent)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent-solid)]" />
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  Staff Engineer Review Summary
                </h4>
              </div>
              <Badge variant={activeAttempt.review.overallScore >= 75 ? 'success' : 'warning'}>
                Overall Score: {activeAttempt.review.overallScore}/100
              </Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {activeAttempt.review.summary}
            </p>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 space-y-1.5">
                <p className="flex items-center gap-1 text-xs font-semibold text-[var(--status-success)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Strengths
                </p>
                <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {activeAttempt.review.strengths.map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--status-warning)]">Gaps Missed</p>
                <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {activeAttempt.review.gaps.map((g, idx) => (
                    <li key={idx}>• {g}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--accent-solid)]">
                  Staff-Level Upgrades
                </p>
                <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {activeAttempt.review.staffLevelUpgrades.map((u, idx) => (
                    <li key={idx}>• {u}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
