import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import {
  FONT_SIZE_PT_MAP,
  MARGIN_PT_MAP,
  RESUME_TEMPLATE_META,
  type ResumeCountryCode,
  type ResumeSectionKey,
} from '@/constants/resume';
import { formatResumeDate, getCountryRule } from '@/lib/resume/countryRules';
import type { ResumeSelectedContent, ResumeStyleConfig } from '@/types/resume';

export interface ResumePdfDocumentProps {
  content: ResumeSelectedContent;
  styleConfig: ResumeStyleConfig;
  country: ResumeCountryCode;
}

function cleanDisplayUrl(raw: string | undefined): string {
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
 * Pure single-column, ATS-compliant @react-pdf/renderer Document.
 * Hard ATS rules enforced:
 * - Single-column linear reading order (zero layout tables, zero text boxes, zero body icons)
 * - Built-in Helvetica / Helvetica-Bold fonts (100% selectable & extractable text)
 * - Contact info directly inside body (never in PDF header/footer regions)
 * - Hyperlinks rendered as visible plain text URLs
 * - Plain-text bullet characters ("- ")
 */
export function ResumePdfDocument({
  content,
  styleConfig,
  country,
}: ResumePdfDocumentProps) {
  const countryRule = getCountryRule(country);
  const templateMeta = RESUME_TEMPLATE_META[styleConfig.templateKey];
  const scale = FONT_SIZE_PT_MAP[styleConfig.fontSize];
  const marginPt = MARGIN_PT_MAP[styleConfig.margins];
  const isCompact = styleConfig.templateKey === 'compact';
  const isModern = styleConfig.templateKey === 'modern';
  const accentColor = templateMeta.accentHex;

  const styles = StyleSheet.create({
    page: {
      fontFamily: 'Helvetica',
      fontSize: scale.body,
      lineHeight: scale.lineHeight,
      color: '#111827',
      backgroundColor: '#FFFFFF',
      paddingTop: marginPt,
      paddingBottom: marginPt,
      paddingLeft: marginPt,
      paddingRight: marginPt,
    },
    headerBlock: {
      marginBottom: isCompact ? 10 : 14,
      alignItems: 'center',
    },
    name: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.name + 1,
      color: isModern ? accentColor : '#111827',
      textTransform: 'uppercase',
      textAlign: 'center',
      marginBottom: 4,
      letterSpacing: 0.6,
    },
    headline: {
      fontFamily: 'Helvetica',
      fontSize: scale.subheading,
      color: '#374151',
      textAlign: 'center',
      marginBottom: 3,
    },
    contactLine: {
      fontSize: scale.meta,
      color: '#4B5563',
      textAlign: 'center',
      marginBottom: 2,
    },
    section: {
      marginBottom: isCompact ? 8 : 11,
    },
    sectionHeading: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.heading,
      color: isModern ? accentColor : '#111827',
      textTransform: 'uppercase',
      letterSpacing: 0.7,
      borderBottomWidth: 0.85,
      borderBottomColor: isModern ? accentColor : '#374151',
      paddingBottom: 2.5,
      marginBottom: isCompact ? 5 : 7,
    },
    paragraph: {
      fontSize: scale.body,
      color: '#1F2937',
      textAlign: 'left',
    },
    itemBlock: {
      marginBottom: isCompact ? 6 : 8,
    },
    itemRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: 1.5,
    },
    itemTitle: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.subheading,
      color: '#111827',
      flex: 1,
      paddingRight: 10,
    },
    itemDate: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.meta,
      color: '#1F2937',
      flexShrink: 0,
    },
    itemSubtitle: {
      fontFamily: 'Helvetica-Oblique',
      fontSize: scale.meta,
      color: '#4B5563',
      marginBottom: 3,
    },
    projectTitleLine: {
      fontSize: scale.body,
      color: '#1F2937',
      marginBottom: 2.5,
    },
    bulletRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: isCompact ? 2 : 2.5,
      paddingLeft: 4,
    },
    bulletSymbol: {
      width: 10,
      fontSize: scale.body,
      color: '#1F2937',
    },
    bulletBody: {
      flex: 1,
      fontSize: scale.body,
      color: '#1F2937',
    },
    boldText: {
      fontFamily: 'Helvetica-Bold',
      color: '#111827',
    },
    refereesBlock: {
      marginTop: 6,
      fontSize: scale.meta,
      color: '#4B5563',
    },
  });

  const locationDisplay = formatLocationForCountry(content.header.location, country);
  const contactParts = Array.from(
    new Set(
      [
        locationDisplay,
        content.header.phone.trim(),
        content.header.email.trim(),
        cleanDisplayUrl(content.header.portfolioUrl),
        cleanDisplayUrl(content.header.linkedinUrl),
        cleanDisplayUrl(content.header.githubUrl),
      ].filter(Boolean),
    ),
  );

  const uaeExtraParts =
    country === 'uae_gulf'
      ? [
          content.header.nationality ? `Nationality: ${content.header.nationality}` : '',
          content.header.visaStatus ? `Visa Status: ${content.header.visaStatus}` : '',
        ].filter(Boolean)
      : [];

  const renderBullet = (key: string, node: React.ReactNode) => (
    <View key={key} style={styles.bulletRow}>
      <Text style={styles.bulletSymbol}>•</Text>
      <Text style={styles.bulletBody}>{node}</Text>
    </View>
  );

  const renderSection = (key: ResumeSectionKey): React.ReactNode => {
    const heading = countryRule.sectionHeadings[key];

    if (key === 'summary') {
      if (!content.summary.trim()) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          <Text style={styles.paragraph}>{content.summary.trim()}</Text>
        </View>
      );
    }

    if (key === 'experience') {
      const selectedExps = content.experiences.filter((e) => e.selected);
      if (selectedExps.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedExps.map((exp) => {
            const startFmt = formatResumeDate(exp.startDate, countryRule.dateFormat);
            const endFmt = formatResumeDate(exp.endDate, countryRule.dateFormat);
            const visibleBullets = exp.bullets.filter((b) => b.selected && b.text.trim());
            const companyLine = [exp.company, exp.location].filter(Boolean).join(' · ');
            return (
              <View key={exp.id} style={styles.itemBlock}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>{exp.role}</Text>
                  <Text style={styles.itemDate}>
                    {startFmt} – {endFmt}
                  </Text>
                </View>
                {companyLine ? <Text style={styles.itemSubtitle}>{companyLine}</Text> : null}
                {visibleBullets.map((b) => renderBullet(b.id, b.text.trim()))}
              </View>
            );
          })}
        </View>
      );
    }

    if (key === 'projects') {
      const selectedProjects = content.projects.filter((p) => p.selected);
      if (selectedProjects.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedProjects.map((proj) => {
            const visibleBullets = proj.bullets.filter((b) => b.selected && b.text.trim());
            const urlText = cleanDisplayUrl(proj.url);
            return (
              <View key={proj.id} style={styles.itemBlock}>
                <Text style={styles.projectTitleLine}>
                  <Text style={styles.boldText}>{proj.title}</Text>
                  {proj.techStack.length > 0 ? ` | ${proj.techStack.join(', ')}` : ''}
                  {urlText ? `  (${urlText})` : ''}
                </Text>
                {visibleBullets.map((b) => renderBullet(b.id, b.text.trim()))}
              </View>
            );
          })}
        </View>
      );
    }

    if (key === 'skills') {
      const selectedSkills = content.skills.filter((s) => s.selected && s.items.length > 0);
      if (selectedSkills.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedSkills.map((group) =>
            renderBullet(
              group.id,
              <>
                <Text style={styles.boldText}>{group.category}: </Text>
                {group.items.join(', ')}
              </>,
            ),
          )}
        </View>
      );
    }

    if (key === 'education') {
      const selectedEdu = content.education.filter((e) => e.selected);
      if (selectedEdu.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedEdu.map((edu) => {
            const dateRange = [
              edu.startDate ? formatResumeDate(edu.startDate, countryRule.dateFormat) : '',
              edu.endDate ? formatResumeDate(edu.endDate, countryRule.dateFormat) : '',
            ]
              .filter(Boolean)
              .join(' – ');
            const honors = (edu.honors ?? []).filter((h) => h.trim());
            const subLine = [edu.institution, edu.grade].filter(Boolean).join(' · ');
            return (
              <View key={edu.id} style={styles.itemBlock}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {edu.degree}
                    {edu.field ? ` in ${edu.field}` : ''}
                  </Text>
                  {dateRange ? <Text style={styles.itemDate}>{dateRange}</Text> : null}
                </View>
                <Text style={styles.itemSubtitle}>{subLine}</Text>
                {honors.map((h, idx) => renderBullet(`${edu.id}-h-${idx}`, h.trim()))}
              </View>
            );
          })}
        </View>
      );
    }

    if (key === 'certifications') {
      const selectedCerts = content.certifications.filter((c) => c.selected);
      if (selectedCerts.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedCerts.map((cert) => {
            const issueFmt = cert.issueDate
              ? formatResumeDate(cert.issueDate, countryRule.dateFormat)
              : '';
            return renderBullet(
              cert.id,
              `${cert.title} — ${cert.issuer}${issueFmt ? ` (${issueFmt})` : ''}`,
            );
          })}
        </View>
      );
    }

    if (key === 'achievements') {
      const selectedAchievements = (content.achievements ?? []).filter((a) => a.selected);
      if (selectedAchievements.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          {selectedAchievements.map((ach) =>
            renderBullet(
              ach.id,
              <>
                <Text style={styles.boldText}>{ach.title}</Text>
                {ach.description ? ` — ${ach.description}` : ''}
              </>,
            ),
          )}
        </View>
      );
    }

    if (key === 'keywords') {
      if (!styleConfig.showKeywordsSection || content.matchedKeywords.length === 0) return null;
      return (
        <View key={key} style={styles.section}>
          <Text style={styles.sectionHeading}>{heading}</Text>
          <Text style={styles.paragraph}>{content.matchedKeywords.join(' | ')}</Text>
        </View>
      );
    }

    return null;
  };

  return (
    <Document
      title={`${content.header.fullName} - ${countryRule.documentTitle}`}
      author={content.header.fullName}
      subject={content.header.headline || 'ATS Resume'}
      keywords={content.matchedKeywords.join(', ')}
    >
      <Page size={countryRule.pageSize} style={styles.page}>
        <View style={styles.headerBlock}>
          <Text style={styles.name}>{content.header.fullName}</Text>
          {content.header.headline ? (
            <Text style={styles.headline}>{content.header.headline}</Text>
          ) : null}
          {contactParts.length > 0 ? (
            <Text style={styles.contactLine}>{contactParts.join('  |  ')}</Text>
          ) : null}
          {uaeExtraParts.length > 0 ? (
            <Text style={styles.contactLine}>{uaeExtraParts.join('  |  ')}</Text>
          ) : null}
        </View>

        {styleConfig.sectionOrder.map((secKey) => renderSection(secKey))}

        {country === 'au_nz' && content.header.includeRefereesLine ? (
          <Text style={styles.refereesBlock}>Referees available upon request.</Text>
        ) : null}
      </Page>
    </Document>
  );
}
