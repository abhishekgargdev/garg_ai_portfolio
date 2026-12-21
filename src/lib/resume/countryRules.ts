import type { ResumeCountryCode, ResumeSectionKey } from '@/constants/resume';

export type ResumePersonalFieldKey =
  | 'location'
  | 'cityStateOnly'
  | 'phone'
  | 'email'
  | 'linkedin'
  | 'github'
  | 'portfolio'
  | 'photo'
  | 'nationality'
  | 'visaStatus'
  | 'referees';

export interface CountryResumeRule {
  code: ResumeCountryCode;
  label: string;
  regionSubtitle: string;
  documentTitle: 'Resume' | 'CV';
  pageSize: 'A4' | 'LETTER';
  spelling: 'US' | 'UK';
  dateFormat: 'MMM YYYY' | 'MM/YYYY';
  defaultMaxPages: 1 | 2;
  maxLengthGuidance: string;
  photoAllowed: boolean;
  photoDefault: boolean;
  allowedPersonalFields: ResumePersonalFieldKey[];
  disallowedPersonalFields: string[];
  sectionHeadings: Record<ResumeSectionKey, string>;
  recommendedSectionOrder: ResumeSectionKey[];
  complianceNotes: string[];
  supportsEuVariant?: boolean;
}

export const COUNTRY_RESUME_RULES: Record<ResumeCountryCode, CountryResumeRule> = {
  india: {
    code: 'india',
    label: 'India',
    regionSubtitle: 'Bengaluru / NCR / Remote India',
    documentTitle: 'Resume',
    pageSize: 'A4',
    spelling: 'UK',
    dateFormat: 'MMM YYYY',
    defaultMaxPages: 2,
    maxLengthGuidance: '1 page for early career; 1–2 pages for Senior/Lead engineers.',
    photoAllowed: true,
    photoDefault: false,
    allowedPersonalFields: ['location', 'phone', 'email', 'linkedin', 'github', 'portfolio'],
    disallowedPersonalFields: ['dateOfBirth', 'maritalStatus', 'fathersName'],
    sectionHeadings: {
      summary: 'Professional Summary',
      experience: 'Work Experience',
      projects: 'Key Projects',
      skills: 'Technical Skills',
      education: 'Education',
      certifications: 'Certifications',
      achievements: 'Achievements & Awards',
      keywords: 'Core Keywords',
    },
    recommendedSectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'achievements',
    ],
    complianceNotes: [
      'Include city/location, phone, email, LinkedIn, and GitHub.',
      'Photo is optional and disabled by default for ATS compliance.',
      'Omit date of birth, marital status, and personal declarations.',
    ],
  },
  us_ca: {
    code: 'us_ca',
    label: 'USA / Canada',
    regionSubtitle: 'US Letter · Strict EEO / ATS Standards',
    documentTitle: 'Resume',
    pageSize: 'LETTER',
    spelling: 'US',
    dateFormat: 'MMM YYYY',
    defaultMaxPages: 1,
    maxLengthGuidance: 'Strictly 1 page under 10 years of experience; 2 pages max for 10+ years.',
    photoAllowed: false,
    photoDefault: false,
    allowedPersonalFields: ['cityStateOnly', 'phone', 'email', 'linkedin', 'github', 'portfolio'],
    disallowedPersonalFields: ['photo', 'age', 'dateOfBirth', 'maritalStatus', 'fullStreetAddress'],
    sectionHeadings: {
      summary: 'Professional Summary',
      experience: 'Work Experience',
      projects: 'Key Projects',
      skills: 'Technical Skills',
      education: 'Education',
      certifications: 'Certifications',
      achievements: 'Achievements & Awards',
      keywords: 'Core Keywords',
    },
    recommendedSectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'achievements',
    ],
    complianceNotes: [
      'US Letter paper size (8.5 × 11 in) with US English spelling.',
      'Never include photo, age, date of birth, marital status, or full street address (City, State only).',
      'Keep to 1 page when showcasing under 10 years of experience.',
    ],
  },
  uk_eu: {
    code: 'uk_eu',
    label: 'UK / Ireland / Europe',
    regionSubtitle: 'A4 CV · UK English · Optional Europass / DACH',
    documentTitle: 'CV',
    pageSize: 'A4',
    spelling: 'UK',
    dateFormat: 'MMM YYYY',
    defaultMaxPages: 2,
    maxLengthGuidance: 'Up to 2 A4 pages (standard UK/EU Curriculum Vitae length).',
    photoAllowed: true,
    photoDefault: false,
    allowedPersonalFields: ['location', 'phone', 'email', 'linkedin', 'github', 'portfolio'],
    disallowedPersonalFields: ['age', 'maritalStatus'],
    sectionHeadings: {
      summary: 'Profile Summary',
      experience: 'Work Experience',
      projects: 'Key Projects',
      skills: 'Technical Skills',
      education: 'Education',
      certifications: 'Certifications',
      achievements: 'Achievements & Awards',
      keywords: 'Core Competencies',
    },
    recommendedSectionOrder: [
      'summary',
      'experience',
      'skills',
      'projects',
      'education',
      'certifications',
      'achievements',
    ],
    complianceNotes: [
      'Uses CV wording, A4 page dimensions, and UK English spelling.',
      'No photo by default (UK/Ireland); optional photo toggle available for Germany/France DACH norms.',
      'Optional Europass-like section ordering (Summary → Experience → Education → Skills → Projects).',
    ],
    supportsEuVariant: true,
  },
  uae_gulf: {
    code: 'uae_gulf',
    label: 'UAE / Gulf (GCC)',
    regionSubtitle: 'Dubai / Abu Dhabi / Riyadh · A4',
    documentTitle: 'CV',
    pageSize: 'A4',
    spelling: 'UK',
    dateFormat: 'MMM YYYY',
    defaultMaxPages: 2,
    maxLengthGuidance: '1–2 A4 pages with clear availability and visa/nationality info when helpful.',
    photoAllowed: true,
    photoDefault: false,
    allowedPersonalFields: [
      'location',
      'phone',
      'email',
      'linkedin',
      'github',
      'portfolio',
      'nationality',
      'visaStatus',
    ],
    disallowedPersonalFields: ['maritalStatus'],
    sectionHeadings: {
      summary: 'Professional Summary',
      experience: 'Work Experience',
      projects: 'Key Projects',
      skills: 'Technical Skills',
      education: 'Education',
      certifications: 'Certifications',
      achievements: 'Achievements & Awards',
      keywords: 'Core Keywords',
    },
    recommendedSectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'achievements',
    ],
    complianceNotes: [
      'Optional Nationality and Visa Status fields supported cleanly in the contact block.',
      'Photo is optional (off by default to keep ATS compatibility spotless).',
      'A4 format with UK English conventions.',
    ],
  },
  au_nz: {
    code: 'au_nz',
    label: 'Australia / New Zealand',
    regionSubtitle: 'Sydney / Melbourne / Auckland · A4',
    documentTitle: 'Resume',
    pageSize: 'A4',
    spelling: 'UK',
    dateFormat: 'MMM YYYY',
    defaultMaxPages: 2,
    maxLengthGuidance: '2 A4 pages standard; concise achievement bullets with optional Referees line.',
    photoAllowed: false,
    photoDefault: false,
    allowedPersonalFields: [
      'location',
      'phone',
      'email',
      'linkedin',
      'github',
      'portfolio',
      'referees',
    ],
    disallowedPersonalFields: ['photo', 'age', 'dateOfBirth', 'maritalStatus'],
    sectionHeadings: {
      summary: 'Professional Summary',
      experience: 'Work Experience',
      projects: 'Key Projects',
      skills: 'Technical Skills',
      education: 'Education',
      certifications: 'Certifications',
      achievements: 'Achievements & Awards',
      keywords: 'Core Keywords',
    },
    recommendedSectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'achievements',
    ],
    complianceNotes: [
      'A4 format, UK/Australian English spelling, no photo or age.',
      'Optional "Referees available on request" line at the end of the document.',
    ],
  },
};

export const EUROPASS_SECTION_ORDER: ResumeSectionKey[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'achievements',
];

export function getCountryRule(code: ResumeCountryCode): CountryResumeRule {
  return COUNTRY_RESUME_RULES[code] ?? COUNTRY_RESUME_RULES.india;
}

/**
 * Formats an ISO/YYYY-MM date string consistently using the selected country's date rule.
 */
export function formatResumeDate(
  rawDate: string | null | undefined,
  format: 'MMM YYYY' | 'MM/YYYY' = 'MMM YYYY',
): string {
  if (!rawDate) return 'Present';
  const trimmed = rawDate.trim();
  if (!trimmed || trimmed.toLowerCase() === 'present') return 'Present';

  const parsed = new Date(trimmed.length === 7 ? `${trimmed}-01` : trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }

  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const year = parsed.getUTCFullYear();
  const monthIdx = parsed.getUTCMonth();

  if (format === 'MM/YYYY') {
    return `${String(monthIdx + 1).padStart(2, '0')}/${year}`;
  }
  return `${monthNames[monthIdx]} ${year}`;
}

/**
 * Computes effective recommended page limit honoring USA/Canada's 1-page rule under 10 years.
 */
export function resolveRecommendedPageLimit(
  country: ResumeCountryCode,
  yearsOfExperience: number,
): 1 | 2 {
  if (country === 'us_ca' && yearsOfExperience < 10) {
    return 1;
  }
  return getCountryRule(country).defaultMaxPages;
}
