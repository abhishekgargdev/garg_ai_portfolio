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
      marginBottom: isCompact ? 8 : 12,
      borderBottomWidth: isModern ? 1.5 : 1,
      borderBottomColor: isModern ? accentColor : '#111827',
      paddingBottom: isCompact ? 6 : 8,
    },
    name: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.name,
      color: isModern ? accentColor : '#0F172A',
      marginBottom: 3,
      letterSpacing: 0.3,
    },
    headline: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.subheading,
      color: '#334155',
      marginBottom: 4,
    },
    contactLine: {
      fontSize: scale.meta,
      color: '#374151',
      marginBottom: 2,
    },
    section: {
      marginBottom: isCompact ? 7 : 10,
    },
    sectionHeading: {
      fontFamily: 'Helvetica-Bold',
      fontSize: scale.heading,
      color: isModern ? accentColor : '#0F172A',
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      borderBottomWidth: 0.75,
      borderBottomColor: isModern ? accentColor : '#CBD5E1',
      paddingBottom: 2,
      marginBottom: isCompact ? 4 : 6,
    },
    paragraph: {
      fontSize: scale.body,
      color: '#1F2937',
    },
    itemBlock: {
      marginBottom: isCompact ? 5 : 7,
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
      color: '#0F172A',
    },
    itemDate: {
      fontSize: scale.meta,
      color: '#475569',
    },
    itemSubtitle: {
      fontSize: scale.meta,
      color: '#334155',
      marginBottom: 2.5,
    },
    bulletLine: {
      fontSize: scale.body,
      color: '#1F2937',
      marginBottom: isCompact ? 1.5 : 2.5,
      paddingLeft: 8,
      textIndent: -8,
    },
    skillRow: {
      fontSize: scale.body,
      color: '#1F2937',
      marginBottom: isCompact ? 2 : 3,
    },
    skillLabel: {
      fontFamily: 'Helvetica-Bold',
      color: '#0F172A',
    },
    refereesBlock: {
      marginTop: 6,
      fontSize: scale.meta,
      color: '#475569',
    },
  });

  const locationDisplay = formatLocationForCountry(content.header.location, country);
  const contactPrimaryParts = [
    locationDisplay,
    content.header.phone.trim(),
    content.header.email.trim(),
  ].filter(Boolean);

  const contactLinkParts = [
    content.header.linkedinUrl ? `LinkedIn: ${cleanDisplayUrl(content.header.linkedinUrl)}` : '',
    content.header.githubUrl ? `GitHub: ${cleanDisplayUrl(content.header.githubUrl)}` : '',
    content.header.portfolioUrl ? `Portfolio: ${cleanDisplayUrl(content.header.portfolioUrl)}` : '',
  ].filter(Boolean);

  const uaeExtraParts =
    country === 'uae_gulf'
      ? [
          content.header.nationality ? `Nationality: ${content.header.nationality}` : '',
          content.header.visaStatus ? `Visa Status: ${content.header.visaStatus}` : '',
        ].filter(Boolean)
      : [];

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
            return (
              <View key={exp.id} style={styles.itemBlock}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {exp.role} — {exp.company}
                  </Text>
                  <Text style={styles.itemDate}>
                    {startFmt} - {endFmt}
                  </Text>
                </View>
                {exp.location ? <Text style={styles.itemSubtitle}>{exp.location}</Text> : null}
                {visibleBullets.map((b) => (
                  <Text key={b.id} style={styles.bulletLine}>
                    - {b.text.trim()}
                  </Text>
                ))}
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
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>{proj.title}</Text>
                  {urlText ? <Text style={styles.itemDate}>{urlText}</Text> : null}
                </View>
                {proj.techStack.length > 0 ? (
                  <Text style={styles.itemSubtitle}>
                    Stack: {proj.techStack.join(', ')}
                  </Text>
                ) : null}
                {visibleBullets.map((b) => (
                  <Text key={b.id} style={styles.bulletLine}>
                    - {b.text.trim()}
                  </Text>
                ))}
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
          {selectedSkills.map((group) => (
            <Text key={group.id} style={styles.skillRow}>
              <Text style={styles.skillLabel}>{group.category}: </Text>
              {group.items.join(', ')}
            </Text>
          ))}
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
              .join(' - ');
            return (
              <View key={edu.id} style={styles.itemBlock}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {edu.degree}
                    {edu.field ? ` in ${edu.field}` : ''}
                  </Text>
                  {dateRange ? <Text style={styles.itemDate}>{dateRange}</Text> : null}
                </View>
                <Text style={styles.itemSubtitle}>
                  {edu.institution}
                  {edu.grade ? ` | ${edu.grade}` : ''}
                </Text>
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
            return (
              <Text key={cert.id} style={styles.bulletLine}>
                - {cert.title} — {cert.issuer}
                {issueFmt ? ` (${issueFmt})` : ''}
              </Text>
            );
          })}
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
          {contactPrimaryParts.length > 0 ? (
            <Text style={styles.contactLine}>{contactPrimaryParts.join(' | ')}</Text>
          ) : null}
          {contactLinkParts.length > 0 ? (
            <Text style={styles.contactLine}>{contactLinkParts.join(' | ')}</Text>
          ) : null}
          {uaeExtraParts.length > 0 ? (
            <Text style={styles.contactLine}>{uaeExtraParts.join(' | ')}</Text>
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
