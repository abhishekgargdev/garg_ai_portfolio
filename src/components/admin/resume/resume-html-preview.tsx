'use client';

import {
  FONT_SIZE_PT_MAP,
  MARGIN_PT_MAP,
  RESUME_TEMPLATE_META,
  type ResumeCountryCode,
  type ResumeSectionKey,
} from '@/constants/resume';
import { formatResumeDate, getCountryRule } from '@/lib/resume/countryRules';
import type { ResumeSelectedContent, ResumeStyleConfig } from '@/types/resume';

export interface ResumeHtmlPreviewProps {
  content: ResumeSelectedContent;
  style: ResumeStyleConfig;
  country: ResumeCountryCode;
  zoomPct: number;
}

function cleanDisplayUrl(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
}

/**
 * Live single-column ATS HTML preview that mirrors the server @react-pdf/renderer output
 * (same section order, country-specific headings, date format, font scale, and paper aspect).
 */
export function ResumeHtmlPreview({
  content,
  style,
  country,
  zoomPct,
}: ResumeHtmlPreviewProps) {
  const rule = getCountryRule(country);
  const templateMeta = RESUME_TEMPLATE_META[style.templateKey];
  const fontScale = FONT_SIZE_PT_MAP[style.fontSize];
  const marginPt = MARGIN_PT_MAP[style.margins];
  const isCompact = style.templateKey === 'compact';

  // Convert PDF points (72 pt/in) to screen px (96 px/in => 1.333x)
  const ptToPx = (pt: number) => `${Math.round(pt * 1.333 * 10) / 10}px`;
  const pageWidthPx = rule.pageSize === 'LETTER' ? 816 : 794;
  const pageMinHeightPx = rule.pageSize === 'LETTER' ? 1056 : 1123;
  const scale = zoomPct / 100;

  const contactItems: string[] = [];
  if (content.header.location) contactItems.push(content.header.location);
  if (content.header.phone) contactItems.push(content.header.phone);
  if (content.header.email) contactItems.push(content.header.email);
  if (content.header.linkedinUrl) contactItems.push(cleanDisplayUrl(content.header.linkedinUrl));
  if (content.header.githubUrl) contactItems.push(cleanDisplayUrl(content.header.githubUrl));
  if (content.header.portfolioUrl) contactItems.push(cleanDisplayUrl(content.header.portfolioUrl));

  const extraRegionalMeta: string[] = [];
  if (country === 'uae_gulf') {
    if (content.header.nationality) {
      extraRegionalMeta.push(`Nationality: ${content.header.nationality}`);
    }
    if (content.header.visaStatus) {
      extraRegionalMeta.push(`Visa Status: ${content.header.visaStatus}`);
    }
  }

  const selectedExperiences = content.experiences.filter((e) => e.selected);
  const selectedProjects = content.projects.filter((p) => p.selected);
  const selectedSkills = content.skills.filter((s) => s.selected && s.items.length > 0);
  const selectedEducation = content.education.filter((e) => e.selected);
  const selectedCertifications = content.certifications.filter((c) => c.selected);

  const renderSection = (key: ResumeSectionKey) => {
    const heading = rule.sectionHeadings[key];
    const headingNode = (
      <h2
        className="mb-1.5 border-b pb-0.5 font-bold uppercase tracking-wider"
        style={{
          fontSize: ptToPx(fontScale.heading),
          color: templateMeta.accentHex,
          borderColor: style.templateKey === 'modern' ? templateMeta.accentHex : '#D1D5DB',
        }}
      >
        {heading}
      </h2>
    );

    if (key === 'summary' && content.summary.trim()) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <p className="text-slate-800">{content.summary}</p>
        </section>
      );
    }

    if (key === 'experience' && selectedExperiences.length > 0) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <div className={isCompact ? 'space-y-2' : 'space-y-3'}>
            {selectedExperiences.map((exp) => {
              const dates = `${formatResumeDate(exp.startDate, rule.dateFormat)} – ${formatResumeDate(exp.endDate, rule.dateFormat)}`;
              const activeBullets = exp.bullets.filter((b) => b.selected);
              return (
                <div key={exp.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span
                      className="font-bold text-slate-900"
                      style={{ fontSize: ptToPx(fontScale.subheading) }}
                    >
                      {exp.role} | {exp.company}
                    </span>
                    <span
                      className="text-slate-600"
                      style={{ fontSize: ptToPx(fontScale.meta) }}
                    >
                      {exp.location ? `${exp.location} | ${dates}` : dates}
                    </span>
                  </div>
                  {activeBullets.length > 0 && (
                    <ul className="mt-1 space-y-0.5 pl-4">
                      {activeBullets.map((b) => (
                        <li key={b.id} className="list-disc text-slate-800">
                          {b.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === 'projects' && selectedProjects.length > 0) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <div className={isCompact ? 'space-y-2' : 'space-y-2.5'}>
            {selectedProjects.map((proj) => {
              const activeBullets = proj.bullets.filter((b) => b.selected);
              return (
                <div key={proj.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span
                      className="font-bold text-slate-900"
                      style={{ fontSize: ptToPx(fontScale.subheading) }}
                    >
                      {proj.title}
                      {proj.techStack.length > 0 ? ` — ${proj.techStack.join(', ')}` : ''}
                    </span>
                    {proj.url && (
                      <span
                        className="text-slate-600"
                        style={{ fontSize: ptToPx(fontScale.meta) }}
                      >
                        {cleanDisplayUrl(proj.url)}
                      </span>
                    )}
                  </div>
                  {activeBullets.length > 0 && (
                    <ul className="mt-1 space-y-0.5 pl-4">
                      {activeBullets.map((b) => (
                        <li key={b.id} className="list-disc text-slate-800">
                          {b.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === 'skills' && selectedSkills.length > 0) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <div className="space-y-0.5">
            {selectedSkills.map((group) => (
              <p key={group.id} className="text-slate-800">
                <span className="font-bold text-slate-900">{group.category}: </span>
                {group.items.join(', ')}
              </p>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'education' && selectedEducation.length > 0) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <div className="space-y-1.5">
            {selectedEducation.map((edu) => {
              const dates = [
                edu.startDate ? formatResumeDate(edu.startDate, rule.dateFormat) : '',
                edu.endDate ? formatResumeDate(edu.endDate, rule.dateFormat) : '',
              ]
                .filter(Boolean)
                .join(' – ');
              return (
                <div key={edu.id} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-slate-900">
                    <span className="font-bold">{edu.degree}</span>
                    {edu.field ? ` in ${edu.field}` : ''} — {edu.institution}
                    {edu.grade ? ` (${edu.grade})` : ''}
                  </span>
                  {dates && (
                    <span
                      className="text-slate-600"
                      style={{ fontSize: ptToPx(fontScale.meta) }}
                    >
                      {dates}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === 'certifications' && selectedCertifications.length > 0) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <div className="space-y-1">
            {selectedCertifications.map((cert) => (
              <div key={cert.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-slate-800">
                  <span className="font-bold text-slate-900">{cert.title}</span> — {cert.issuer}
                  {cert.credentialUrl ? ` (${cleanDisplayUrl(cert.credentialUrl)})` : ''}
                </span>
                {cert.issueDate && (
                  <span
                    className="text-slate-600"
                    style={{ fontSize: ptToPx(fontScale.meta) }}
                  >
                    {formatResumeDate(cert.issueDate, rule.dateFormat)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (
      key === 'keywords' &&
      style.showKeywordsSection &&
      content.matchedKeywords.length > 0
    ) {
      return (
        <section key={key} className={isCompact ? 'mb-2.5' : 'mb-3.5'}>
          {headingNode}
          <p className="text-slate-700">{content.matchedKeywords.join(' • ')}</p>
        </section>
      );
    }

    return null;
  };

  return (
    <div className="w-full overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
      <div
        className="mx-auto origin-top transition-transform duration-150"
        style={{
          width: `${Math.round(pageWidthPx * scale)}px`,
          minHeight: `${Math.round(pageMinHeightPx * scale)}px`,
        }}
      >
        <article
          aria-label="Live ATS resume preview"
          className="origin-top-left bg-white text-slate-900 shadow-xl"
          style={{
            width: `${pageWidthPx}px`,
            minHeight: `${pageMinHeightPx}px`,
            padding: ptToPx(marginPt),
            fontFamily: 'Helvetica, Arial, sans-serif',
            fontSize: ptToPx(fontScale.body),
            lineHeight: fontScale.lineHeight,
            transform: `scale(${scale})`,
          }}
        >
          <header
            className="mb-3.5 border-b pb-2.5"
            style={{
              borderColor: style.templateKey === 'modern' ? templateMeta.accentHex : '#111827',
            }}
          >
            <h1
              className="font-bold tracking-tight"
              style={{
                fontSize: ptToPx(fontScale.name),
                color: style.templateKey === 'modern' ? templateMeta.accentHex : '#111827',
              }}
            >
              {content.header.fullName}
            </h1>
            {content.header.headline && (
              <p
                className="mt-0.5 font-medium text-slate-700"
                style={{ fontSize: ptToPx(fontScale.subheading) }}
              >
                {content.header.headline}
              </p>
            )}
            {contactItems.length > 0 && (
              <p
                className="mt-1 text-slate-700"
                style={{ fontSize: ptToPx(fontScale.meta) }}
              >
                {contactItems.join('  |  ')}
              </p>
            )}
            {extraRegionalMeta.length > 0 && (
              <p
                className="mt-0.5 text-slate-600"
                style={{ fontSize: ptToPx(fontScale.meta) }}
              >
                {extraRegionalMeta.join('  |  ')}
              </p>
            )}
          </header>

          {style.sectionOrder.map((secKey) => renderSection(secKey))}

          {country === 'au_nz' && content.header.includeRefereesLine && (
            <p
              className="mt-3 border-t border-slate-200 pt-2 italic text-slate-600"
              style={{ fontSize: ptToPx(fontScale.meta) }}
            >
              Referees available upon request.
            </p>
          )}
        </article>
      </div>
    </div>
  );
}
