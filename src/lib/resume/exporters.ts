import React from 'react';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import {
  RESUME_TEMPLATE_META,
  type ResumeCountryCode,
  type ResumeSectionKey,
} from '@/constants/resume';
import { formatResumeDate, getCountryRule } from '@/lib/resume/countryRules';
import { ResumePdfDocument } from '@/lib/resume/pdf-document';
import type { ResumeSelectedContent, ResumeStyleConfig } from '@/types/resume';

function cleanUrl(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function formatLocationForCountry(location: string, country: ResumeCountryCode): string {
  const cleaned = location.trim();
  if (!cleaned) return '';
  if (country === 'us_ca') {
    const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
    return parts.slice(-2).join(', ');
  }
  return cleaned;
}

/**
 * Renders the ATS-compliant resume PDF buffer strictly on the server via @react-pdf/renderer.
 */
export async function renderResumePdfBuffer(
  content: ResumeSelectedContent,
  styleConfig: ResumeStyleConfig,
  country: ResumeCountryCode,
): Promise<Buffer> {
  const element = React.createElement(ResumePdfDocument, {
    content,
    styleConfig,
    country,
  }) as unknown as React.ReactElement<DocumentProps>;
  const pdfBuffer = await renderToBuffer(element);
  return Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer);
}

/**
 * Renders a clean, single-column ATS-compliant DOCX buffer via `docx`.
 */
export async function renderResumeDocxBuffer(
  content: ResumeSelectedContent,
  styleConfig: ResumeStyleConfig,
  country: ResumeCountryCode,
): Promise<Buffer> {
  const rule = getCountryRule(country);
  const accentHex = RESUME_TEMPLATE_META[styleConfig.templateKey].accentHex.replace('#', '');
  const children: Paragraph[] = [];

  // Header block in document body (never inside Word headers/footers)
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: content.header.fullName,
          bold: true,
          size: 36,
          color: styleConfig.templateKey === 'modern' ? accentHex : '111827',
          font: 'Calibri',
        }),
      ],
      spacing: { after: 60 },
    }),
  );

  if (content.header.headline) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: content.header.headline,
            bold: true,
            size: 22,
            color: '334155',
            font: 'Calibri',
          }),
        ],
        spacing: { after: 80 },
      }),
    );
  }

  const primaryContact = [
    formatLocationForCountry(content.header.location, country),
    content.header.phone.trim(),
    content.header.email.trim(),
  ].filter(Boolean);

  const linkContact = [
    content.header.linkedinUrl ? `LinkedIn: ${cleanUrl(content.header.linkedinUrl)}` : '',
    content.header.githubUrl ? `GitHub: ${cleanUrl(content.header.githubUrl)}` : '',
    content.header.portfolioUrl ? `Portfolio: ${cleanUrl(content.header.portfolioUrl)}` : '',
  ].filter(Boolean);

  if (primaryContact.length > 0) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: primaryContact.join(' | '), size: 19, font: 'Calibri' })],
        spacing: { after: 40 },
      }),
    );
  }
  if (linkContact.length > 0) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: linkContact.join(' | '), size: 19, font: 'Calibri' })],
        spacing: { after: 140 },
      }),
    );
  }

  if (country === 'uae_gulf' && (content.header.nationality || content.header.visaStatus)) {
    const uaeLine = [
      content.header.nationality ? `Nationality: ${content.header.nationality}` : '',
      content.header.visaStatus ? `Visa Status: ${content.header.visaStatus}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    children.push(
      new Paragraph({
        children: [new TextRun({ text: uaeLine, size: 19, font: 'Calibri' })],
        spacing: { after: 120 },
      }),
    );
  }

  const pushHeading = (title: string) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: title.toUpperCase(),
            bold: true,
            size: 22,
            color: styleConfig.templateKey === 'modern' ? accentHex : '111827',
            font: 'Calibri',
          }),
        ],
        border: {
          bottom: { color: accentHex, size: 6, style: BorderStyle.SINGLE },
        },
        spacing: { before: 160, after: 80 },
      }),
    );
  };

  const addSection = (key: ResumeSectionKey) => {
    const heading = rule.sectionHeadings[key];

    if (key === 'summary' && content.summary.trim()) {
      pushHeading(heading);
      children.push(
        new Paragraph({
          children: [new TextRun({ text: content.summary.trim(), size: 20, font: 'Calibri' })],
          spacing: { after: 100 },
        }),
      );
    }

    if (key === 'experience') {
      const items = content.experiences.filter((e) => e.selected);
      if (items.length === 0) return;
      pushHeading(heading);
      for (const exp of items) {
        const range = `${formatResumeDate(exp.startDate, rule.dateFormat)} - ${formatResumeDate(exp.endDate, rule.dateFormat)}`;
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${exp.role} — ${exp.company}`, bold: true, size: 21, font: 'Calibri' }),
              new TextRun({ text: `   (${range})`, size: 19, color: '475569', font: 'Calibri' }),
            ],
            spacing: { before: 80, after: 40 },
          }),
        );
        if (exp.location) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: exp.location, size: 18, color: '475569', font: 'Calibri' })],
              spacing: { after: 40 },
            }),
          );
        }
        for (const b of exp.bullets.filter((x) => x.selected && x.text.trim())) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: `- ${b.text.trim()}`, size: 20, font: 'Calibri' })],
              spacing: { after: 40 },
              indent: { left: 240, hanging: 140 },
            }),
          );
        }
      }
    }

    if (key === 'projects') {
      const items = content.projects.filter((p) => p.selected);
      if (items.length === 0) return;
      pushHeading(heading);
      for (const proj of items) {
        const urlSuffix = proj.url ? ` (${cleanUrl(proj.url)})` : '';
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: proj.title, bold: true, size: 21, font: 'Calibri' }),
              new TextRun({ text: urlSuffix, size: 18, color: '475569', font: 'Calibri' }),
            ],
            spacing: { before: 80, after: 30 },
          }),
        );
        if (proj.techStack.length > 0) {
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `Stack: ${proj.techStack.join(', ')}`,
                  size: 18,
                  color: '334155',
                  font: 'Calibri',
                }),
              ],
              spacing: { after: 40 },
            }),
          );
        }
        for (const b of proj.bullets.filter((x) => x.selected && x.text.trim())) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: `- ${b.text.trim()}`, size: 20, font: 'Calibri' })],
              spacing: { after: 40 },
              indent: { left: 240, hanging: 140 },
            }),
          );
        }
      }
    }

    if (key === 'skills') {
      const groups = content.skills.filter((s) => s.selected && s.items.length > 0);
      if (groups.length === 0) return;
      pushHeading(heading);
      for (const group of groups) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${group.category}: `, bold: true, size: 20, font: 'Calibri' }),
              new TextRun({ text: group.items.join(', '), size: 20, font: 'Calibri' }),
            ],
            spacing: { after: 50 },
          }),
        );
      }
    }

    if (key === 'education') {
      const items = content.education.filter((e) => e.selected);
      if (items.length === 0) return;
      pushHeading(heading);
      for (const edu of items) {
        const range = [
          edu.startDate ? formatResumeDate(edu.startDate, rule.dateFormat) : '',
          edu.endDate ? formatResumeDate(edu.endDate, rule.dateFormat) : '',
        ]
          .filter(Boolean)
          .join(' - ');
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${edu.degree}${edu.field ? ` in ${edu.field}` : ''}`,
                bold: true,
                size: 20,
                font: 'Calibri',
              }),
              new TextRun({
                text: range ? ` (${range})` : '',
                size: 19,
                color: '475569',
                font: 'Calibri',
              }),
            ],
            spacing: { before: 60, after: 30 },
          }),
        );
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${edu.institution}${edu.grade ? ` | ${edu.grade}` : ''}`,
                size: 19,
                font: 'Calibri',
              }),
            ],
            spacing: { after: 60 },
          }),
        );
      }
    }

    if (key === 'certifications') {
      const items = content.certifications.filter((c) => c.selected);
      if (items.length === 0) return;
      pushHeading(heading);
      for (const cert of items) {
        const issued = cert.issueDate
          ? ` (${formatResumeDate(cert.issueDate, rule.dateFormat)})`
          : '';
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `• ${cert.title} — ${cert.issuer}${issued}`,
                size: 20,
                font: 'Calibri',
              }),
            ],
            spacing: { after: 40 },
          }),
        );
      }
    }

    if (key === 'achievements') {
      const items = (content.achievements ?? []).filter((a) => a.selected);
      if (items.length === 0) return;
      pushHeading(heading);
      for (const ach of items) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: '• ', size: 20, font: 'Calibri' }),
              new TextRun({ text: ach.title, bold: true, size: 20, font: 'Calibri' }),
              ...(ach.description
                ? [new TextRun({ text: ` — ${ach.description}`, size: 20, font: 'Calibri' })]
                : []),
            ],
            spacing: { after: 40 },
            indent: { left: 240, hanging: 140 },
          }),
        );
      }
    }

    if (key === 'keywords' && styleConfig.showKeywordsSection && content.matchedKeywords.length > 0) {
      pushHeading(heading);
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: content.matchedKeywords.join(' | '), size: 19, font: 'Calibri' }),
          ],
          spacing: { after: 60 },
        }),
      );
    }
  };

  for (const secKey of styleConfig.sectionOrder) {
    addSection(secKey);
  }

  if (country === 'au_nz' && content.header.includeRefereesLine) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'Referees available upon request.',
            italics: true,
            size: 19,
            color: '475569',
            font: 'Calibri',
          }),
        ],
        spacing: { before: 140 },
      }),
    );
  }

  const doc = new Document({
    creator: content.header.fullName,
    title: `${content.header.fullName} - ${rule.documentTitle}`,
    sections: [
      {
        properties: {
          page: {
            size:
              rule.pageSize === 'LETTER'
                ? { width: 12240, height: 15840 }
                : { width: 11906, height: 16838 },
          },
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

/**
 * Generates clean plain-text (.txt) formatted for online application portals (Workday, Lever, Greenhouse).
 */
export function renderResumePlainText(
  content: ResumeSelectedContent,
  styleConfig: ResumeStyleConfig,
  country: ResumeCountryCode,
): string {
  const rule = getCountryRule(country);
  const lines: string[] = [];

  lines.push(content.header.fullName.toUpperCase());
  if (content.header.headline) lines.push(content.header.headline);

  const contact = [
    formatLocationForCountry(content.header.location, country),
    content.header.phone.trim(),
    content.header.email.trim(),
  ].filter(Boolean);
  if (contact.length > 0) lines.push(contact.join(' | '));

  const links = [
    content.header.linkedinUrl ? `LinkedIn: ${cleanUrl(content.header.linkedinUrl)}` : '',
    content.header.githubUrl ? `GitHub: ${cleanUrl(content.header.githubUrl)}` : '',
    content.header.portfolioUrl ? `Portfolio: ${cleanUrl(content.header.portfolioUrl)}` : '',
  ].filter(Boolean);
  if (links.length > 0) lines.push(links.join(' | '));

  if (country === 'uae_gulf') {
    const uae = [
      content.header.nationality ? `Nationality: ${content.header.nationality}` : '',
      content.header.visaStatus ? `Visa Status: ${content.header.visaStatus}` : '',
    ].filter(Boolean);
    if (uae.length > 0) lines.push(uae.join(' | '));
  }

  lines.push('');

  for (const key of styleConfig.sectionOrder) {
    const heading = rule.sectionHeadings[key].toUpperCase();

    if (key === 'summary' && content.summary.trim()) {
      lines.push(heading, '-'.repeat(heading.length), content.summary.trim(), '');
    } else if (key === 'experience') {
      const items = content.experiences.filter((e) => e.selected);
      if (items.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const exp of items) {
        const range = `${formatResumeDate(exp.startDate, rule.dateFormat)} - ${formatResumeDate(exp.endDate, rule.dateFormat)}`;
        lines.push(`${exp.role} | ${exp.company} (${range})${exp.location ? ` — ${exp.location}` : ''}`);
        for (const b of exp.bullets.filter((x) => x.selected && x.text.trim())) {
          lines.push(`- ${b.text.trim()}`);
        }
        lines.push('');
      }
    } else if (key === 'projects') {
      const items = content.projects.filter((p) => p.selected);
      if (items.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const proj of items) {
        lines.push(`${proj.title}${proj.url ? ` (${cleanUrl(proj.url)})` : ''}`);
        if (proj.techStack.length > 0) lines.push(`Stack: ${proj.techStack.join(', ')}`);
        for (const b of proj.bullets.filter((x) => x.selected && x.text.trim())) {
          lines.push(`- ${b.text.trim()}`);
        }
        lines.push('');
      }
    } else if (key === 'skills') {
      const groups = content.skills.filter((s) => s.selected && s.items.length > 0);
      if (groups.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const g of groups) {
        lines.push(`${g.category}: ${g.items.join(', ')}`);
      }
      lines.push('');
    } else if (key === 'education') {
      const items = content.education.filter((e) => e.selected);
      if (items.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const edu of items) {
        const range = [
          edu.startDate ? formatResumeDate(edu.startDate, rule.dateFormat) : '',
          edu.endDate ? formatResumeDate(edu.endDate, rule.dateFormat) : '',
        ]
          .filter(Boolean)
          .join(' - ');
        lines.push(
          `${edu.degree}${edu.field ? ` in ${edu.field}` : ''} — ${edu.institution}${range ? ` (${range})` : ''}${edu.grade ? ` | ${edu.grade}` : ''}`,
        );
      }
      lines.push('');
    } else if (key === 'certifications') {
      const items = content.certifications.filter((c) => c.selected);
      if (items.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const cert of items) {
        const issued = cert.issueDate
          ? ` (${formatResumeDate(cert.issueDate, rule.dateFormat)})`
          : '';
        lines.push(`- ${cert.title} — ${cert.issuer}${issued}`);
      }
      lines.push('');
    } else if (key === 'achievements') {
      const items = (content.achievements ?? []).filter((a) => a.selected);
      if (items.length === 0) continue;
      lines.push(heading, '-'.repeat(heading.length));
      for (const ach of items) {
        lines.push(`- ${ach.title}${ach.description ? ` — ${ach.description}` : ''}`);
      }
      lines.push('');
    } else if (
      key === 'keywords' &&
      styleConfig.showKeywordsSection &&
      content.matchedKeywords.length > 0
    ) {
      lines.push(heading, '-'.repeat(heading.length), content.matchedKeywords.join(' | '), '');
    }
  }

  if (country === 'au_nz' && content.header.includeRefereesLine) {
    lines.push('Referees available upon request.');
  }

  return lines.join('\n').trim() + '\n';
}
