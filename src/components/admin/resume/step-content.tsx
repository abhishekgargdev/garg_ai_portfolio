'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  GripVertical,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Switch,
  Textarea,
} from '@/components/ui';
import type { ResumeCountryCode } from '@/constants/resume';
import type { ResumeSelectedContent } from '@/types/resume';

export interface StepContentProps {
  content: ResumeSelectedContent;
  country: ResumeCountryCode;
  onChange: (next: ResumeSelectedContent) => void;
  isRewriting: boolean;
  onRegenerateWithAi: () => void;
  onBack: () => void;
  onContinue: () => void;
}

function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length || from === to) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

export function StepContent({
  content,
  country,
  onChange,
  isRewriting,
  onRegenerateWithAi,
  onBack,
  onContinue,
}: StepContentProps) {
  const [dragExpIdx, setDragExpIdx] = useState<number | null>(null);
  const [dragProjIdx, setDragProjIdx] = useState<number | null>(null);

  const summaryWords = content.summary.trim().split(/\s+/).filter(Boolean).length;

  const updateHeader = (patch: Partial<ResumeSelectedContent['header']>) => {
    onChange({ ...content, header: { ...content.header, ...patch } });
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Header &amp; Contact Information (Body Block)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Placed inside the document body (never PDF headers/footers) with visible plain-text
              URLs.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isRewriting}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={onRegenerateWithAi}
          >
            Re-run AI Tailoring
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <FormField label="Full Name" htmlFor="hdr-name">
            <Input
              id="hdr-name"
              value={content.header.fullName}
              onChange={(e) => updateHeader({ fullName: e.target.value })}
            />
          </FormField>
          <FormField label="Headline / Target Title" htmlFor="hdr-headline">
            <Input
              id="hdr-headline"
              value={content.header.headline}
              onChange={(e) => updateHeader({ headline: e.target.value })}
            />
          </FormField>
          <FormField
            label={country === 'us_ca' ? 'City, State Only' : 'Location'}
            htmlFor="hdr-location"
          >
            <Input
              id="hdr-location"
              value={content.header.location}
              onChange={(e) => updateHeader({ location: e.target.value })}
              placeholder={country === 'us_ca' ? 'San Francisco, CA' : 'Bengaluru, India'}
            />
          </FormField>
          <FormField label="Email" htmlFor="hdr-email">
            <Input
              id="hdr-email"
              value={content.header.email}
              onChange={(e) => updateHeader({ email: e.target.value })}
            />
          </FormField>
          <FormField label="Phone" htmlFor="hdr-phone">
            <Input
              id="hdr-phone"
              value={content.header.phone}
              onChange={(e) => updateHeader({ phone: e.target.value })}
              placeholder="+91 ..."
            />
          </FormField>
          <FormField label="LinkedIn URL" htmlFor="hdr-linkedin">
            <Input
              id="hdr-linkedin"
              value={content.header.linkedinUrl}
              onChange={(e) => updateHeader({ linkedinUrl: e.target.value })}
            />
          </FormField>
          <FormField label="GitHub URL" htmlFor="hdr-github">
            <Input
              id="hdr-github"
              value={content.header.githubUrl}
              onChange={(e) => updateHeader({ githubUrl: e.target.value })}
            />
          </FormField>
          <FormField label="Portfolio URL" htmlFor="hdr-portfolio">
            <Input
              id="hdr-portfolio"
              value={content.header.portfolioUrl}
              onChange={(e) => updateHeader({ portfolioUrl: e.target.value })}
            />
          </FormField>

          {country === 'uae_gulf' && (
            <>
              <FormField label="Nationality (UAE Optional)" htmlFor="hdr-nationality">
                <Input
                  id="hdr-nationality"
                  value={content.header.nationality}
                  onChange={(e) => updateHeader({ nationality: e.target.value })}
                  placeholder="e.g., Indian"
                />
              </FormField>
              <FormField label="Visa Status (UAE Optional)" htmlFor="hdr-visa">
                <Input
                  id="hdr-visa"
                  value={content.header.visaStatus}
                  onChange={(e) => updateHeader({ visaStatus: e.target.value })}
                  placeholder="e.g., Ready to Relocate / UAE Golden Visa"
                />
              </FormField>
            </>
          )}
        </div>

        {country === 'au_nz' && (
          <Switch
            id="au-referees-toggle"
            checked={Boolean(content.header.includeRefereesLine)}
            onChange={(checked) => updateHeader({ includeRefereesLine: checked })}
            label='Include "Referees available upon request." line'
          />
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-solid)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Professional Summary (Target: 3 Lines / ~45–65 words)
            </h3>
          </div>
          <Badge variant={summaryWords <= 75 ? 'success' : 'warning'}>
            {summaryWords} words
          </Badge>
        </div>
        <Textarea
          rows={3}
          aria-label="Professional summary"
          value={content.summary}
          onChange={(e) => onChange({ ...content, summary: e.target.value })}
        />
      </Card>

      <Card className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Experience &amp; Bullets (Drag or Use Arrows to Reorder)
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Toggle roles or individual bullets on/off and edit inline. Only real metrics from your
            portfolio are preserved.
          </p>
        </div>

        <div className="space-y-3">
          {content.experiences.map((exp, expIdx) => (
            <div
              key={exp.id}
              draggable
              onDragStart={() => setDragExpIdx(expIdx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragExpIdx !== null) {
                  onChange({
                    ...content,
                    experiences: moveItem(content.experiences, dragExpIdx, expIdx),
                  });
                }
                setDragExpIdx(null);
              }}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <GripVertical className="h-4 w-4 cursor-grab text-[var(--text-muted)]" />
                  <Switch
                    checked={exp.selected}
                    onChange={(checked) =>
                      onChange({
                        ...content,
                        experiences: content.experiences.map((item) =>
                          item.id === exp.id ? { ...item, selected: checked } : item,
                        ),
                      })
                    }
                  />
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {exp.role} — {exp.company}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Relevance: {exp.relevanceScore}%
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Move experience up"
                    disabled={expIdx === 0}
                    onClick={() =>
                      onChange({
                        ...content,
                        experiences: moveItem(content.experiences, expIdx, expIdx - 1),
                      })
                    }
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Move experience down"
                    disabled={expIdx === content.experiences.length - 1}
                    onClick={() =>
                      onChange({
                        ...content,
                        experiences: moveItem(content.experiences, expIdx, expIdx + 1),
                      })
                    }
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {exp.selected && (
                <div className="space-y-2 pl-4">
                  {exp.bullets.map((bullet, bIdx) => (
                    <div key={bullet.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={bullet.selected}
                        aria-label={`Include bullet ${bIdx + 1}`}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            experiences: content.experiences.map((item) =>
                              item.id === exp.id
                                ? {
                                    ...item,
                                    bullets: item.bullets.map((b) =>
                                      b.id === bullet.id ? { ...b, selected: e.target.checked } : b,
                                    ),
                                  }
                                : item,
                            ),
                          })
                        }
                        className="mt-3 h-4 w-4 accent-[var(--accent-solid)] cursor-pointer"
                      />
                      <Input
                        value={bullet.text}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            experiences: content.experiences.map((item) =>
                              item.id === exp.id
                                ? {
                                    ...item,
                                    bullets: item.bullets.map((b) =>
                                      b.id === bullet.id ? { ...b, text: e.target.value } : b,
                                    ),
                                  }
                                : item,
                            ),
                          })
                        }
                        className="flex-1 text-xs"
                      />
                      <div className="flex items-center gap-0.5 pt-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={bIdx === 0}
                          aria-label="Move bullet up"
                          onClick={() =>
                            onChange({
                              ...content,
                              experiences: content.experiences.map((item) =>
                                item.id === exp.id
                                  ? { ...item, bullets: moveItem(item.bullets, bIdx, bIdx - 1) }
                                  : item,
                              ),
                            })
                          }
                        >
                          <ArrowUp className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={bIdx === exp.bullets.length - 1}
                          aria-label="Move bullet down"
                          onClick={() =>
                            onChange({
                              ...content,
                              experiences: content.experiences.map((item) =>
                                item.id === exp.id
                                  ? { ...item, bullets: moveItem(item.bullets, bIdx, bIdx + 1) }
                                  : item,
                              ),
                            })
                          }
                        >
                          <ArrowDown className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Projects Ranked by Relevance
        </h3>
        <div className="space-y-2.5">
          {content.projects.map((proj, projIdx) => (
            <div
              key={proj.id}
              draggable
              onDragStart={() => setDragProjIdx(projIdx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragProjIdx !== null) {
                  onChange({
                    ...content,
                    projects: moveItem(content.projects, dragProjIdx, projIdx),
                  });
                }
                setDragProjIdx(null);
              }}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <GripVertical className="h-4 w-4 cursor-grab text-[var(--text-muted)]" />
                  <Switch
                    checked={proj.selected}
                    onChange={(checked) =>
                      onChange({
                        ...content,
                        projects: content.projects.map((item) =>
                          item.id === proj.id ? { ...item, selected: checked } : item,
                        ),
                      })
                    }
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {proj.title}
                  </span>
                  <Badge variant="neutral">{proj.relevanceScore}% match</Badge>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={projIdx === 0}
                    aria-label="Move project up"
                    onClick={() =>
                      onChange({
                        ...content,
                        projects: moveItem(content.projects, projIdx, projIdx - 1),
                      })
                    }
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={projIdx === content.projects.length - 1}
                    aria-label="Move project down"
                    onClick={() =>
                      onChange({
                        ...content,
                        projects: moveItem(content.projects, projIdx, projIdx + 1),
                      })
                    }
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              {proj.selected && (
                <div className="space-y-1.5 pl-4">
                  {proj.bullets.map((b) => (
                    <div key={b.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={b.selected}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            projects: content.projects.map((item) =>
                              item.id === proj.id
                                ? {
                                    ...item,
                                    bullets: item.bullets.map((x) =>
                                      x.id === b.id ? { ...x, selected: e.target.checked } : x,
                                    ),
                                  }
                                : item,
                            ),
                          })
                        }
                        className="h-4 w-4 accent-[var(--accent-solid)] cursor-pointer"
                      />
                      <Input
                        value={b.text}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            projects: content.projects.map((item) =>
                              item.id === proj.id
                                ? {
                                    ...item,
                                    bullets: item.bullets.map((x) =>
                                      x.id === b.id ? { ...x, text: e.target.value } : x,
                                    ),
                                  }
                                : item,
                            ),
                          })
                        }
                        className="flex-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Skill Categories</h3>
          <div className="space-y-2">
            {content.skills.map((group) => (
              <div
                key={group.id}
                className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
              >
                <Switch
                  checked={group.selected}
                  onChange={(checked) =>
                    onChange({
                      ...content,
                      skills: content.skills.map((s) =>
                        s.id === group.id ? { ...s, selected: checked } : s,
                      ),
                    })
                  }
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">{group.category}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {group.items.join(', ')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Education &amp; Certifications
          </h3>
          <div className="space-y-2">
            {content.education.map((edu) => (
              <div
                key={edu.id}
                className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
              >
                <Switch
                  checked={edu.selected}
                  onChange={(checked) =>
                    onChange({
                      ...content,
                      education: content.education.map((e) =>
                        e.id === edu.id ? { ...e, selected: checked } : e,
                      ),
                    })
                  }
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {edu.degree} — {edu.institution}
                  </p>
                </div>
              </div>
            ))}
            {content.certifications.map((cert) => (
              <div
                key={cert.id}
                className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
              >
                <Switch
                  checked={cert.selected}
                  onChange={(checked) =>
                    onChange({
                      ...content,
                      certifications: content.certifications.map((c) =>
                        c.id === cert.id ? { ...c, selected: checked } : c,
                      ),
                    })
                  }
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">{cert.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">{cert.issuer}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={onBack}>
          Back
        </Button>
        <Button
          variant="primary"
          rightIcon={<ArrowRight className="h-4 w-4" />}
          onClick={onContinue}
        >
          Continue to Style, Preview &amp; Export
        </Button>
      </div>
    </div>
  );
}
