'use client';

import {
  Briefcase,
  FileSearch,
  Globe2,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Select,
  Textarea,
} from '@/components/ui';
import {
  RESUME_COUNTRIES,
  RESUME_ROLE_TEMPLATES,
  RESUME_SENIORITIES,
  type ResumeCountryCode,
  type ResumeEuStyle,
  type ResumeMode,
  type ResumeSeniority,
} from '@/constants/resume';
import {
  COUNTRY_RESUME_RULES,
  getCountryRule,
  resolveRecommendedPageLimit,
} from '@/lib/resume/countryRules';
import { cn } from '@/lib/utils';
import type { ResumeTargetInput } from '@/types/resume';

export interface StepTargetProps {
  target: ResumeTargetInput;
  onChange: (next: ResumeTargetInput) => void;
  isBusy: boolean;
  onNext: () => void;
}

const MODE_CARDS: Array<{
  id: ResumeMode;
  title: string;
  description: string;
  icon: typeof Briefcase;
}> = [
  {
    id: 'general',
    title: 'General Master',
    description: 'Broad, high-impact ATS resume tailored from your live portfolio.',
    icon: Layers,
  },
  {
    id: 'jd',
    title: 'Tailored to JD',
    description: 'Paste a Job Description or public URL for match scoring & targeted bullets.',
    icon: FileSearch,
  },
  {
    id: 'country',
    title: 'By Country Format',
    description: 'Enforce strict India, USA/Canada, UK/EU, UAE/Gulf, or AU/NZ norms.',
    icon: Globe2,
  },
  {
    id: 'role',
    title: 'By Role Template',
    description: 'Curated presets for AI Engineer, Full Stack, Lead, Frontend, or Backend.',
    icon: Briefcase,
  },
];

export function StepTarget({ target, onChange, isBusy, onNext }: StepTargetProps) {
  const countryRule = getCountryRule(target.country);

  const handleCountryChange = (nextCountry: ResumeCountryCode) => {
    const recommendedLimit = resolveRecommendedPageLimit(nextCountry, target.yearsOfExperience);
    onChange({
      ...target,
      country: nextCountry,
      pageLimit: recommendedLimit,
    });
  };

  const handleRolePresetSelect = (presetId: string) => {
    const preset = RESUME_ROLE_TEMPLATES.find((r) => r.id === presetId);
    if (!preset) return;
    onChange({
      ...target,
      roleTemplateId: preset.id,
      targetJobTitle: preset.targetJobTitle,
      seniority: preset.seniority,
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          1. Choose Generation Mode
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODE_CARDS.map((card) => {
            const Icon = card.icon;
            const active = target.mode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onChange({ ...target, mode: card.id })}
                className={cn(
                  'flex flex-col items-start gap-2 rounded-[var(--radius-md)] border p-4 text-left transition-all cursor-pointer',
                  active
                    ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-sm)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                )}
              >
                <span
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)]',
                    active
                      ? 'bg-accent-gradient text-slate-950'
                      : 'bg-[var(--bg-elevated)] text-[var(--accent-solid)]',
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {card.title}
                </span>
                <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {card.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {target.mode === 'role' && (
        <Card className="space-y-3">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Select Role Template Preset
          </p>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {RESUME_ROLE_TEMPLATES.map((preset) => {
              const selected = target.roleTemplateId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleRolePresetSelect(preset.id)}
                  className={cn(
                    'rounded-[var(--radius-md)] border p-3.5 text-left transition-colors cursor-pointer',
                    selected
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]',
                  )}
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{preset.label}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Target Job Title" htmlFor="resume-target-role" required>
            <Input
              id="resume-target-role"
              value={target.targetJobTitle}
              onChange={(e) => onChange({ ...target, targetJobTitle: e.target.value })}
              placeholder="e.g., Senior AI & Full Stack Engineer"
            />
          </FormField>

          <FormField label="Target Company (Optional)" htmlFor="resume-company">
            <Input
              id="resume-company"
              value={target.company}
              onChange={(e) => onChange({ ...target, company: e.target.value })}
              placeholder="e.g., Anthropic, Stripe, Vercel"
            />
          </FormField>

          <FormField label="Country / Region Standard" htmlFor="resume-country">
            <Select
              id="resume-country"
              value={target.country}
              onChange={(e) => handleCountryChange(e.target.value as ResumeCountryCode)}
              options={RESUME_COUNTRIES.map((code) => ({
                value: code,
                label: `${COUNTRY_RESUME_RULES[code].label} — ${COUNTRY_RESUME_RULES[code].pageSize} (${COUNTRY_RESUME_RULES[code].documentTitle})`,
              }))}
            />
          </FormField>

          <FormField label="Seniority Level" htmlFor="resume-seniority">
            <Select
              id="resume-seniority"
              value={target.seniority}
              onChange={(e) =>
                onChange({ ...target, seniority: e.target.value as ResumeSeniority })
              }
              options={RESUME_SENIORITIES.map((lvl) => ({
                value: lvl,
                label: lvl.charAt(0).toUpperCase() + lvl.slice(1),
              }))}
            />
          </FormField>

          <FormField label="Years of Experience to Highlight" htmlFor="resume-yoe">
            <Input
              id="resume-yoe"
              type="number"
              min={0}
              max={40}
              value={target.yearsOfExperience}
              onChange={(e) =>
                onChange({
                  ...target,
                  yearsOfExperience: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                })
              }
            />
          </FormField>

          <FormField label="Page Limit" htmlFor="resume-page-limit">
            <Select
              id="resume-page-limit"
              value={String(target.pageLimit)}
              onChange={(e) =>
                onChange({ ...target, pageLimit: e.target.value === '2' ? 2 : 1 })
              }
              options={[
                { value: '1', label: '1 Page (Concise / USA under 10 yrs)' },
                { value: '2', label: '2 Pages (Senior / CV Format)' },
              ]}
            />
          </FormField>
        </div>

        {countryRule.supportsEuVariant && (
          <FormField
            label="UK / Europe Layout Variant"
            htmlFor="resume-eu-style"
            hint="Standard UK/EU omits photo; Europass places Education right after Experience."
          >
            <Select
              id="resume-eu-style"
              value={target.euStyle}
              onChange={(e) => onChange({ ...target, euStyle: e.target.value as ResumeEuStyle })}
              options={[
                { value: 'standard', label: 'UK / Ireland Standard CV (No photo)' },
                { value: 'europass', label: 'Europass-like Section Order' },
                { value: 'dach_photo', label: 'Germany / France Style (Photo optional)' },
              ]}
            />
          </FormField>
        )}

        <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-solid)]" />
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Active Country Rules: {countryRule.label}
            </span>
            <Badge variant="accent">{countryRule.pageSize}</Badge>
            <Badge variant="neutral">{countryRule.spelling} English</Badge>
            <Badge variant="neutral">{countryRule.dateFormat}</Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{countryRule.maxLengthGuidance}</p>
          <ul className="space-y-1 text-[11px] text-[var(--text-muted)]">
            {countryRule.complianceNotes.map((note, idx) => (
              <li key={idx}>• {note}</li>
            ))}
          </ul>
        </div>
      </Card>

      {target.mode === 'jd' && (
        <Card className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Job Description Input
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Paste the full JD text below OR supply a public job posting URL for server-side
              cleaning and extraction.
            </p>
          </div>

          <FormField
            label="Job Posting URL (Optional)"
            htmlFor="resume-jd-url"
            hint="Used if JD text box is empty. Private/internal URLs are blocked."
          >
            <Input
              id="resume-jd-url"
              type="url"
              value={target.jdUrl}
              onChange={(e) => onChange({ ...target, jdUrl: e.target.value })}
              placeholder="https://jobs.lever.co/company/role-id"
            />
          </FormField>

          <FormField label="Job Description Text" htmlFor="resume-jd-text">
            <Textarea
              id="resume-jd-text"
              rows={7}
              value={target.jdText}
              onChange={(e) => onChange({ ...target, jdText: e.target.value })}
              placeholder="Paste the complete job description (responsibilities, required skills, qualifications)..."
            />
          </FormField>
        </Card>
      )}

      <div className="flex justify-end">
        <Button
          variant="primary"
          isLoading={isBusy}
          leftIcon={<Sparkles className="h-4 w-4" />}
          onClick={onNext}
        >
          {target.mode === 'jd' ? 'Analyze JD & Compute Match Score' : 'Auto-Select & Tailor Content'}
        </Button>
      </div>
    </div>
  );
}
