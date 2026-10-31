'use client';

import { useEffect, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Layers,
  Save,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { DomainRating, LearningProfileRecord } from '@/types/learning';

export interface SkillGapRadarProps {
  profile: LearningProfileRecord;
  isAnalyzing: boolean;
  isSavingRatings: boolean;
  onRunAnalysis: () => void;
  onSaveRatings: (domains: DomainRating[]) => void;
}

export function SkillGapRadar({
  profile,
  isAnalyzing,
  isSavingRatings,
  onRunAnalysis,
  onSaveRatings,
}: SkillGapRadarProps) {
  const [draftDomains, setDraftDomains] = useState<DomainRating[]>(profile.domains);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraftDomains(profile.domains);
    setDirty(false);
  }, [profile]);

  const handleSliderChange = (index: number, nextValue: number) => {
    setDraftDomains((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, selfRating: nextValue } : item)),
    );
    setDirty(true);
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                9-Domain Engineering Depth Radar
              </h2>
              {profile.lastAnalyzedAt && (
                <Badge variant="neutral">
                  Analyzed {new Date(profile.lastAnalyzedAt).toLocaleDateString()}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              Compares your self-rating against AI-estimated depth computed from your database
              Skills, Projects, Experience, and Target Companies&apos; tech stacks.
            </p>
          </div>

          <Button
            variant="primary"
            size="sm"
            isLoading={isAnalyzing}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={onRunAnalysis}
          >
            Run AI Skill Gap Analysis
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="flex flex-col justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4 xl:col-span-7">
            <div className="mb-2 flex flex-wrap items-center justify-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
                Self-Rating
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                AI-Estimated Depth
              </span>
            </div>

            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="74%" data={draftDomains}>
                  <PolarGrid stroke="var(--border-strong)" />
                  <PolarAngleAxis
                    dataKey="domain"
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 100]}
                    tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Radar
                    name="Self-Rating"
                    dataKey="selfRating"
                    stroke="#14B8A6"
                    fill="#14B8A6"
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                  <Radar
                    name="AI-Estimated Depth"
                    dataKey="aiEstimatedDepth"
                    stroke="#0EA5E9"
                    fill="#0EA5E9"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-3 xl:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Calibrate Your Self-Ratings
              </p>
              <Button
                variant={dirty ? 'primary' : 'secondary'}
                size="sm"
                disabled={!dirty}
                isLoading={isSavingRatings}
                leftIcon={<Save className="h-3.5 w-3.5" />}
                onClick={() => onSaveRatings(draftDomains)}
              >
                Save Ratings
              </Button>
            </div>

            <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
              {draftDomains.map((item, idx) => {
                const delta = item.selfRating - item.aiEstimatedDepth;
                return (
                  <div
                    key={item.domain}
                    className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.domain}
                      </span>
                      <span className="tabular-numerals text-[11px] text-[var(--text-muted)]">
                        Self <strong className="text-teal-400">{item.selfRating}</strong> · AI{' '}
                        <strong className="text-sky-400">{item.aiEstimatedDepth}</strong>
                        {Math.abs(delta) >= 10 && (
                          <span className="ml-1 text-[var(--status-warning)]">
                            ({delta > 0 ? `+${delta}` : delta})
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      aria-label={`Self rating for ${item.domain}`}
                      value={item.selfRating}
                      onChange={(e) => handleSliderChange(idx, Number(e.target.value))}
                      className="h-2 w-full accent-[var(--accent-solid)] cursor-pointer"
                    />
                    {item.notes && (
                      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                        {item.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-success)]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Core Strengths</span>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {profile.strengths.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-warning)]">
            <AlertTriangle className="h-4 w-4" />
            <span>Weak or Shallow Areas</span>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {profile.weakAreas.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-solid)]">
            <Compass className="h-4 w-4" />
            <span>Emerging Technologies Worth Learning</span>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {profile.emergingTech.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Layers className="h-4 w-4 text-[var(--accent-solid)]" />
            <span>System Design &amp; Architecture Gaps</span>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {profile.architectureGaps.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
