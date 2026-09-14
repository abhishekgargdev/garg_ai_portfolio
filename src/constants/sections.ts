export const PORTFOLIO_SECTION_KEYS = [
  'about',
  'journey',
  'beyond-the-code',
  'experience',
  'education',
  'projects',
  'skills',
  'achievements',
  'certifications',
  'articles',
  'testimonials',
  'contact',
] as const;

export type PortfolioSectionKey = (typeof PORTFOLIO_SECTION_KEYS)[number];

export interface PortfolioSectionMeta {
  key: PortfolioSectionKey;
  id: PortfolioSectionKey;
  label: string;
  eyebrow: string;
  description: string;
}

export const PORTFOLIO_SECTIONS: Record<PortfolioSectionKey, PortfolioSectionMeta> = {
  about: {
    key: 'about',
    id: 'about',
    label: 'About',
    eyebrow: 'Introduction',
    description: 'Background, engineering philosophy, and core technical focus.',
  },
  journey: {
    key: 'journey',
    id: 'journey',
    label: 'Journey',
    eyebrow: 'Timeline',
    description: 'Key milestones across engineering, systems architecture, and AI.',
  },
  'beyond-the-code': {
    key: 'beyond-the-code',
    id: 'beyond-the-code',
    label: 'Beyond the Code',
    eyebrow: 'Interests',
    description: 'Creative pursuits, community involvement, and perspectives outside engineering.',
  },
  experience: {
    key: 'experience',
    id: 'experience',
    label: 'Experience',
    eyebrow: 'Career',
    description: 'Roles, technical leadership, and measurable product impact.',
  },
  education: {
    key: 'education',
    id: 'education',
    label: 'Education',
    eyebrow: 'Academic Foundation',
    description: 'Degrees, coursework, and formal engineering training.',
  },
  projects: {
    key: 'projects',
    id: 'projects',
    label: 'Projects',
    eyebrow: 'Selected Work',
    description: 'Production systems, full-stack platforms, and applied AI engineering.',
  },
  skills: {
    key: 'skills',
    id: 'skills',
    label: 'Toolkit',
    eyebrow: 'Toolkit',
    description: 'Languages, frameworks, distributed systems, and LLM tooling.',
  },
  achievements: {
    key: 'achievements',
    id: 'achievements',
    label: 'Achievements',
    eyebrow: 'Recognition',
    description: 'Awards, notable deliverables, and engineering honors.',
  },
  certifications: {
    key: 'certifications',
    id: 'certifications',
    label: 'Certifications',
    eyebrow: 'Credentials',
    description: 'Verified industry certifications and technical specializations.',
  },
  articles: {
    key: 'articles',
    id: 'articles',
    label: 'Articles',
    eyebrow: 'Writing',
    description: 'Deep dives on architecture, TypeScript, Next.js, and production AI.',
  },
  testimonials: {
    key: 'testimonials',
    id: 'testimonials',
    label: 'Testimonials',
    eyebrow: 'Endorsements',
    description: 'Recommendations from engineering leaders, teammates, and partners.',
  },
  contact: {
    key: 'contact',
    id: 'contact',
    label: 'Contact',
    eyebrow: 'Get in Touch',
    description: 'Direct channels for engineering leadership, advisory, and collaborations.',
  },
};

export const DEFAULT_SECTION_ORDER: PortfolioSectionKey[] = [...PORTFOLIO_SECTION_KEYS];

export const DEFAULT_SECTION_VISIBILITY: Record<PortfolioSectionKey, boolean> = {
  about: true,
  journey: true,
  'beyond-the-code': true,
  experience: true,
  education: true,
  projects: true,
  skills: true,
  achievements: true,
  certifications: true,
  articles: true,
  testimonials: true,
  contact: true,
};
