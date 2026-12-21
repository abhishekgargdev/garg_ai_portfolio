import zlib from 'node:zlib';
import type { ResumeCountryCode, ResumeExportFormat } from '@/constants/resume';
import { getCountryRule } from '@/lib/resume/countryRules';
import type {
  AtsCheckItem,
  AtsCheckReport,
  ResumeSelectedContent,
  ResumeStyleConfig,
} from '@/types/resume';

function sanitizeFilenameSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  return cleaned || fallback;
}

/**
 * Generates an ATS-friendly sanitized filename:
 * `AbhishekGarg_{Role}_{Company}_{YYYYMMDD}.{ext}`
 */
export function buildResumeFilename(
  targetRole: string,
  company: string,
  ext: ResumeExportFormat,
  date = new Date(),
): string {
  const rolePart = sanitizeFilenameSegment(targetRole, 'Engineer');
  const companyPart = sanitizeFilenameSegment(company, 'General');
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `AbhishekGarg_${rolePart}_${companyPart}_${yyyy}${mm}${dd}.${ext}`;
}

function unescapePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_m, oct: string) => String.fromCharCode(parseInt(oct, 8)));
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  // Detect UTF-16BE BOM or 2-byte glyph encoding vs ASCII
  if (padded.startsWith('FEFF') || padded.startsWith('feff')) {
    let out = '';
    for (let i = 4; i + 3 < padded.length; i += 4) {
      const code = parseInt(padded.slice(i, i + 4), 16);
      if (code >= 32 && code < 65534) out += String.fromCharCode(code);
    }
    return out;
  }
  let ascii = '';
  for (let i = 0; i + 1 < padded.length; i += 2) {
    const code = parseInt(padded.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) {
      ascii += String.fromCharCode(code);
    } else if (code === 10 || code === 13 || code === 9) {
      ascii += ' ';
    }
  }
  return ascii;
}

function extractTextOperatorsFromStream(streamText: string): string[] {
  const fragments: string[] = [];
  const btBlocks = streamText.match(/BT[\s\S]*?ET/g) ?? [streamText];

  for (const block of btBlocks) {
    // Match TJ arrays: [(Hello) -20 (World)] TJ or [<4865> 10 <6C6C6F>] TJ
    const tjArrayRegex = /\[([\s\S]*?)\]\s*TJ/g;
    let m: RegExpExecArray | null;
    while ((m = tjArrayRegex.exec(block)) !== null) {
      const inner = m[1];
      let line = '';
      const tokenRegex = /\((?:\\.|[^\\)])*\)|<([0-9A-Fa-f\s]+)>/g;
      let tok: RegExpExecArray | null;
      while ((tok = tokenRegex.exec(inner)) !== null) {
        if (tok[0].startsWith('(')) {
          line += unescapePdfLiteralString(tok[0].slice(1, -1));
        } else if (tok[1]) {
          line += decodePdfHexString(tok[1]);
        }
      }
      if (line.trim()) fragments.push(line);
    }

    // Match single Tj strings: (Hello) Tj or <48656C6C6F> Tj
    const tjSingleRegex = /(?:\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]+)>)\s*Tj/g;
    while ((m = tjSingleRegex.exec(block)) !== null) {
      const piece = m[1] !== undefined ? unescapePdfLiteralString(m[1]) : decodePdfHexString(m[2] ?? '');
      if (piece.trim()) fragments.push(piece);
    }
  }

  return fragments;
}

/**
 * Extracts real selectable text from a generated PDF Buffer by inflating FlateDecode streams
 * and parsing PDF text operators (Tj / TJ).
 */
export function extractTextFromPdfBuffer(pdfBuffer: Buffer): {
  text: string;
  pageCount: number;
} {
  const latin1 = pdfBuffer.toString('latin1');
  const pageMatches = latin1.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = Math.max(1, pageMatches ? pageMatches.length : 1);

  const chunks: string[] = [];
  const streamToken = Buffer.from('stream');
  const endStreamToken = Buffer.from('endstream');

  let offset = 0;
  while (offset < pdfBuffer.length) {
    const startIdx = pdfBuffer.indexOf(streamToken, offset);
    if (startIdx === -1) break;

    let dataStart = startIdx + streamToken.length;
    if (pdfBuffer[dataStart] === 0x0d && pdfBuffer[dataStart + 1] === 0x0a) {
      dataStart += 2;
    } else if (pdfBuffer[dataStart] === 0x0a || pdfBuffer[dataStart] === 0x0d) {
      dataStart += 1;
    }

    const endIdx = pdfBuffer.indexOf(endStreamToken, dataStart);
    if (endIdx === -1) break;

    const rawSlice = pdfBuffer.subarray(dataStart, endIdx);
    const headerContext = pdfBuffer
      .subarray(Math.max(0, startIdx - 250), startIdx)
      .toString('latin1');

    let decodedText = '';
    if (/\/FlateDecode\b/.test(headerContext)) {
      try {
        decodedText = zlib.inflateSync(rawSlice).toString('latin1');
      } catch {
        try {
          decodedText = zlib.inflateRawSync(rawSlice).toString('latin1');
        } catch {
          decodedText = '';
        }
      }
    } else {
      decodedText = rawSlice.toString('latin1');
    }

    if (decodedText) {
      chunks.push(...extractTextOperatorsFromStream(decodedText));
    }

    offset = endIdx + endStreamToken.length;
  }

  const text = chunks
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { text, pageCount };
}

function normalizeForMatch(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9+#.\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Runs a full ATS compliance audit on the actual rendered PDF buffer:
 * verifies selectable text, expected standard headings, layout retention,
 * JD keyword coverage %, page limit adherence, and date format consistency.
 */
export function runAtsCheck(params: {
  pdfBuffer: Buffer;
  content: ResumeSelectedContent;
  style: ResumeStyleConfig;
  country: ResumeCountryCode;
  jdKeywords: string[];
  pageLimit: 1 | 2;
}): AtsCheckReport {
  const { pdfBuffer, content, style, country, jdKeywords, pageLimit } = params;
  const countryRule = getCountryRule(country);
  const { text: extractedText, pageCount } = extractTextFromPdfBuffer(pdfBuffer);
  const normalizedExtracted = normalizeForMatch(extractedText);

  const words = extractedText ? extractedText.split(/\s+/).filter(Boolean) : [];
  const textSelectable = extractedText.length >= 120 && words.length >= 25;

  // Determine expected visible headings based on selected sections
  const expectedHeadings: string[] = [];
  for (const key of style.sectionOrder) {
    if (key === 'summary' && content.summary.trim()) {
      expectedHeadings.push(countryRule.sectionHeadings.summary);
    } else if (key === 'experience' && content.experiences.some((e) => e.selected)) {
      expectedHeadings.push(countryRule.sectionHeadings.experience);
    } else if (key === 'projects' && content.projects.some((p) => p.selected)) {
      expectedHeadings.push(countryRule.sectionHeadings.projects);
    } else if (key === 'skills' && content.skills.some((s) => s.selected && s.items.length > 0)) {
      expectedHeadings.push(countryRule.sectionHeadings.skills);
    } else if (key === 'education' && content.education.some((e) => e.selected)) {
      expectedHeadings.push(countryRule.sectionHeadings.education);
    } else if (key === 'certifications' && content.certifications.some((c) => c.selected)) {
      expectedHeadings.push(countryRule.sectionHeadings.certifications);
    } else if (key === 'achievements' && (content.achievements ?? []).some((a) => a.selected)) {
      expectedHeadings.push(countryRule.sectionHeadings.achievements);
    } else if (key === 'keywords' && style.showKeywordsSection && content.matchedKeywords.length > 0) {
      expectedHeadings.push(countryRule.sectionHeadings.keywords);
    }
  }

  const detectedHeadings: string[] = [];
  const missingExpectedHeadings: string[] = [];
  for (const heading of expectedHeadings) {
    if (normalizedExtracted.includes(normalizeForMatch(heading))) {
      detectedHeadings.push(heading);
    } else {
      missingExpectedHeadings.push(heading);
    }
  }

  // Layout retention: verify key source anchors (name, companies, project titles) survived PDF rendering
  const anchors: string[] = [
    content.header.fullName,
    ...content.experiences.filter((e) => e.selected).map((e) => e.company),
    ...content.projects.filter((p) => p.selected).map((p) => p.title),
    ...content.education.filter((e) => e.selected).map((e) => e.institution),
  ].filter((a) => a.trim().length > 1);

  const retainedAnchors = anchors.filter((a) => normalizedExtracted.includes(normalizeForMatch(a)));
  const layoutRetentionPct =
    anchors.length > 0 ? Math.round((retainedAnchors.length / anchors.length) * 100) : 100;

  // Keyword coverage % against JD keywords (or matched keywords if no JD provided)
  const targetKeywords = Array.from(
    new Set(
      (jdKeywords.length > 0 ? jdKeywords : content.matchedKeywords)
        .map((k) => k.trim())
        .filter((k) => k.length > 1),
    ),
  );
  const coveredKeywords = targetKeywords.filter((kw) =>
    normalizedExtracted.includes(normalizeForMatch(kw)),
  );
  const keywordCoveragePct =
    targetKeywords.length > 0 ? Math.round((coveredKeywords.length / targetKeywords.length) * 100) : 100;

  // Date consistency check on extracted PDF text
  const mmmYyyyDates = extractedText.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\b/g) ?? [];
  const slashDates = extractedText.match(/\b\d{2}\/\d{4}\b/g) ?? [];
  const dateFormatConsistent =
    countryRule.dateFormat === 'MM/YYYY'
      ? mmmYyyyDates.length === 0
      : slashDates.length === 0;

  const checks: AtsCheckItem[] = [
    {
      id: 'selectable-text',
      label: 'Selectable & Extractable PDF Text',
      status: textSelectable ? 'pass' : 'fail',
      detail: textSelectable
        ? `Extracted ${words.length} real words (${extractedText.length} chars) from rendered PDF.`
        : 'Extracted text is too short; verify fonts and content.',
    },
    {
      id: 'standard-headings',
      label: 'Standard ATS Section Headings',
      status: missingExpectedHeadings.length === 0 ? 'pass' : 'warn',
      detail:
        missingExpectedHeadings.length === 0
          ? `All ${detectedHeadings.length} section headings detected cleanly (${detectedHeadings.join(', ')}).`
          : `Missing headings in extracted text: ${missingExpectedHeadings.join(', ')}.`,
    },
    {
      id: 'layout-retention',
      label: 'Single-Column Layout Integrity',
      status: layoutRetentionPct >= 90 ? 'pass' : layoutRetentionPct >= 70 ? 'warn' : 'fail',
      detail: `${layoutRetentionPct}% of key entity anchors (name, companies, projects, education) extracted without layout loss.`,
    },
    {
      id: 'keyword-coverage',
      label: 'Target Keyword Coverage',
      status:
        targetKeywords.length === 0
          ? 'pass'
          : keywordCoveragePct >= 70
            ? 'pass'
            : keywordCoveragePct >= 45
              ? 'warn'
              : 'fail',
      detail:
        targetKeywords.length === 0
          ? 'No JD keywords supplied; general resume structure verified.'
          : `${coveredKeywords.length}/${targetKeywords.length} (${keywordCoveragePct}%) verified target keywords found in PDF text.`,
    },
    {
      id: 'page-length',
      label: `Page Limit (${pageLimit} page${pageLimit === 1 ? '' : 's'} max)`,
      status: pageCount <= pageLimit ? 'pass' : 'warn',
      detail:
        pageCount <= pageLimit
          ? `Rendered at ${pageCount} ${countryRule.pageSize} page${pageCount === 1 ? '' : 's'} (within target ${pageLimit}-page limit).`
          : `Rendered at ${pageCount} pages, exceeding the ${pageLimit}-page target. Consider Compact template or trimming bullets.`,
    },
    {
      id: 'date-consistency',
      label: `Consistent Date Format (${countryRule.dateFormat})`,
      status: dateFormatConsistent ? 'pass' : 'warn',
      detail: dateFormatConsistent
        ? `All dates follow ${countryRule.dateFormat} formatting.`
        : 'Mixed date formats detected; normalize all dates to one standard format.',
    },
  ];

  // Weighted score (0-100)
  let score = 0;
  score += textSelectable ? 25 : 0;
  score += expectedHeadings.length > 0 ? Math.round((detectedHeadings.length / expectedHeadings.length) * 20) : 20;
  score += Math.round((layoutRetentionPct / 100) * 20);
  score += Math.round((keywordCoveragePct / 100) * 15);
  score += pageCount <= pageLimit ? 10 : 4;
  score += dateFormatConsistent ? 10 : 5;

  return {
    score: Math.min(100, Math.max(0, score)),
    textSelectable,
    extractedCharacterCount: extractedText.length,
    extractedWordCount: words.length,
    detectedHeadings,
    missingExpectedHeadings,
    layoutRetentionPct,
    keywordCoveragePct,
    estimatedPages: pageCount,
    dateFormatConsistent,
    checks,
  };
}
