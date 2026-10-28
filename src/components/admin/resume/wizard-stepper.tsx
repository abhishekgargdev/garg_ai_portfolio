'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ResumeWizardStep = 1 | 2 | 3 | 4;

export interface WizardStepperProps {
  currentStep: ResumeWizardStep;
  maxReachedStep: ResumeWizardStep;
  isJdMode: boolean;
  onSelectStep: (step: ResumeWizardStep) => void;
}

const STEPS: Array<{ step: ResumeWizardStep; title: string; subtitle: string }> = [
  { step: 1, title: 'Target', subtitle: 'Mode, JD & Country' },
  { step: 2, title: 'Analyze JD', subtitle: 'Match Score & Gaps' },
  { step: 3, title: 'Content', subtitle: 'Bullets & Summary' },
  { step: 4, title: 'Style & Export', subtitle: 'ATS Check & PDF' },
];

export function WizardStepper({
  currentStep,
  maxReachedStep,
  isJdMode,
  onSelectStep,
}: WizardStepperProps) {
  return (
    <nav aria-label="Resume builder steps" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {STEPS.map((item) => {
        const isSkipped = item.step === 2 && !isJdMode;
        const isActive = currentStep === item.step;
        const isCompleted = currentStep > item.step && !isSkipped;
        const canClick = !isSkipped && item.step <= maxReachedStep;

        return (
          <button
            key={item.step}
            type="button"
            disabled={!canClick}
            onClick={() => canClick && onSelectStep(item.step)}
            aria-current={isActive ? 'step' : undefined}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-left transition-colors',
              isActive
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : isCompleted
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-accent)] cursor-pointer'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 text-[var(--text-muted)]',
              !canClick && 'cursor-not-allowed opacity-60',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                isActive
                  ? 'bg-accent-gradient text-slate-950'
                  : isCompleted
                    ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]',
              )}
            >
              {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.step}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{item.title}</span>
              <span className="block truncate text-[11px] text-[var(--text-muted)]">
                {isSkipped ? 'Optional (JD mode)' : item.subtitle}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
