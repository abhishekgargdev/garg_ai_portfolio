export const RESUME_MODES = ['general', 'jd', 'country', 'role'] as const;
export type ResumeMode = (typeof RESUME_MODES)[number];

export const RESUME_COUNTRIES = [
  'india',
  'us_ca',
  'uk_eu',
  'uae_gulf',
  'au_nz',
] as const;
export type ResumeCountryCode = (typeof RESUME_COUNTRIES)[number];

export const RESUME_SENIORITIES = [
  'mid',
  'senior',
  'staff',
  'lead',
  'principal',
] as const;
export type ResumeSeniority = (typeof RESUME_SENIORITIES)[number];

export const RESUME_TEMPLATES = ['classic', 'modern', 'compact'] as const;
export type ResumeTemplateKey = (typeof RESUME_TEMPLATES)[number];

export const RESUME_SECTION_KEYS = [
  'summary',
  'experience',
  'skills',
  'projects',
  'education',
  'certifications',
  'achievements',
  'keywords',
] as const;
export type ResumeSectionKey = (typeof RESUME_SECTION_KEYS)[number];

export const RESUME_FONT_SIZES = ['sm', 'md', 'lg'] as const;
export type ResumeFontSize = (typeof RESUME_FONT_SIZES)[number];

export const RESUME_MARGINS = ['narrow', 'normal', 'wide'] as const;
export type ResumeMarginPreset = (typeof RESUME_MARGINS)[number];

export const RESUME_EXPORT_FORMATS = ['pdf', 'docx', 'txt'] as const;
export type ResumeExportFormat = (typeof RESUME_EXPORT_FORMATS)[number];

export const RESUME_EU_STYLES = ['standard', 'europass', 'dach_photo'] as const;
export type ResumeEuStyle = (typeof RESUME_EU_STYLES)[number];

export interface RoleTemplatePreset {
  id: string;
  label: string;
  targetJobTitle: string;
  seniority: ResumeSeniority;
  focusKeywords: string[];
  description: string;
}

export const RESUME_ROLE_TEMPLATES: RoleTemplatePreset[] = [
  {
    id: 'senior-ai-fullstack',
    label: 'Senior AI / Full Stack Engineer',
    targetJobTitle: 'Senior AI & Full Stack Engineer',
    seniority: 'senior',
    focusKeywords: ['Next.js', 'TypeScript', 'Node.js', 'LLM', 'RAG', 'MongoDB', 'React'],
    description: 'Balanced emphasis on production LLM integrations, MERN/Next.js architecture, and measurable latency/cost impact.',
  },
  {
    id: 'ai-engineer',
    label: 'Applied AI / LLM Engineer',
    targetJobTitle: 'Senior Applied AI Engineer',
    seniority: 'senior',
    focusKeywords: ['LLM', 'RAG', 'Agents', 'Prompt Engineering', 'Vector Search', 'Evaluation', 'TypeScript', 'Python'],
    description: 'Highlights multi-provider LLM routing, retrieval pipelines, structured outputs, guardrails, and observability.',
  },
  {
    id: 'staff-fullstack',
    label: 'Staff / Lead Full Stack Engineer',
    targetJobTitle: 'Lead Full Stack Engineer',
    seniority: 'lead',
    focusKeywords: ['System Design', 'TypeScript', 'Next.js', 'Node.js', 'Redis', 'MongoDB', 'CI/CD', 'Mentorship'],
    description: 'Emphasizes system architecture, scalability, caching, cross-functional ownership, and technical leadership.',
  },
  {
    id: 'frontend-architect',
    label: 'Senior Frontend / Next.js Engineer',
    targetJobTitle: 'Senior Frontend Engineer (React & Next.js)',
    seniority: 'senior',
    focusKeywords: ['React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'Core Web Vitals', 'Accessibility', 'Design Systems'],
    description: 'Focuses on App Router SSR/RSC performance, accessible UI architecture, design systems, and state management.',
  },
  {
    id: 'backend-node',
    label: 'Senior Backend / Node.js Engineer',
    targetJobTitle: 'Senior Backend Engineer (Node.js & TypeScript)',
    seniority: 'senior',
    focusKeywords: ['Node.js', 'TypeScript', 'MongoDB', 'Redis', 'REST APIs', 'Authentication', 'Queues', 'Observability'],
    description: 'Prioritizes API architecture, database indexing, caching strategies, security hardening, and reliability.',
  },
];

export const RESUME_TEMPLATE_META: Record<
  ResumeTemplateKey,
  {
    label: string;
    description: string;
    accentHex: string;
    defaultFontSize: ResumeFontSize;
    defaultMargin: ResumeMarginPreset;
  }
> = {
  classic: {
    label: 'Classic ATS',
    description: 'Pure black & charcoal single-column layout with crisp horizontal rules. Maximum ATS parser compatibility.',
    accentHex: '#111827',
    defaultFontSize: 'md',
    defaultMargin: 'normal',
  },
  modern: {
    label: 'Modern Single-Column',
    description: 'Subtle deep-teal accent on headings and divider rules while keeping 100% single-column ATS structure.',
    accentHex: '#0F766E',
    defaultFontSize: 'md',
    defaultMargin: 'normal',
  },
  compact: {
    label: 'Compact 1-Page',
    description: 'Tight vertical rhythm and dense skill/bullet spacing tailored to fit rich engineering impact onto 1 page.',
    accentHex: '#1E293B',
    defaultFontSize: 'sm',
    defaultMargin: 'narrow',
  },
};

export const FONT_SIZE_PT_MAP: Record<
  ResumeFontSize,
  { body: number; name: number; heading: number; subheading: number; meta: number; lineHeight: number }
> = {
  sm: { body: 9, name: 17, heading: 10.5, subheading: 9.5, meta: 8.5, lineHeight: 1.28 },
  md: { body: 10, name: 19, heading: 11.5, subheading: 10.5, meta: 9, lineHeight: 1.35 },
  lg: { body: 11, name: 21, heading: 12.5, subheading: 11.5, meta: 9.5, lineHeight: 1.4 },
};

export const MARGIN_PT_MAP: Record<ResumeMarginPreset, number> = {
  narrow: 30,
  normal: 42,
  wide: 54,
};

export const RESUME_DEFAULT_SECTION_ORDER: ResumeSectionKey[] = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'achievements',
  'keywords',
];
