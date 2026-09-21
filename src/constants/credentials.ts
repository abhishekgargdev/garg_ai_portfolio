export const EXPERIENCE_EMPLOYMENT_TYPES = [
  'full-time',
  'internship',
  'contract',
  'freelance',
  'part-time',
] as const;

export type EmploymentType = (typeof EXPERIENCE_EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  'full-time': 'Full-time',
  internship: 'Internship',
  contract: 'Contract',
  freelance: 'Freelance',
  'part-time': 'Part-time',
};

export const CERTIFICATION_SORT_OPTIONS = ['newest', 'oldest'] as const;
export type CertificationSortOption = (typeof CERTIFICATION_SORT_OPTIONS)[number];

export const ACHIEVEMENT_CATEGORIES = [
  'engineering',
  'ai',
  'leadership',
  'recognition',
  'open-source',
  'speaking',
  'other',
] as const;

export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  engineering: 'Engineering',
  ai: 'Applied AI',
  leadership: 'Leadership',
  recognition: 'Recognition',
  'open-source': 'Open Source',
  speaking: 'Speaking',
  other: 'Milestone',
};

export const TESTIMONIAL_RELATIONS = ['manager', 'colleague', 'client'] as const;
export type TestimonialRelation = (typeof TESTIMONIAL_RELATIONS)[number];

export const TESTIMONIAL_RELATION_LABELS: Record<TestimonialRelation, string> = {
  manager: 'Manager',
  colleague: 'Colleague',
  client: 'Client',
};

export const TESTIMONIAL_AUTOPLAY_MS = 6500;

export const EXPERIENCE_SECTION_COPY = {
  eyebrow: 'Career History',
  title: 'Professional Experience',
  subtitle:
    'Roles across enterprise AI engineering, full-stack product delivery, and progressive technical leadership.',
} as const;

export const EDUCATION_SECTION_COPY = {
  eyebrow: 'Academic Foundation',
  title: 'Education',
  subtitle: 'Formal computer science foundations and core engineering coursework.',
} as const;

export const CERTIFICATIONS_SECTION_COPY = {
  eyebrow: 'Verified Credentials',
  title: 'Certifications',
  subtitle:
    'Industry credentials spanning cloud architecture, distributed databases, and applied AI engineering.',
} as const;

export const ACHIEVEMENTS_SECTION_COPY = {
  eyebrow: 'Impact & Recognition',
  title: 'Key Achievements',
  subtitle: 'Measurable engineering deliverables, architectural milestones, and team awards.',
} as const;

export const TESTIMONIALS_SECTION_COPY = {
  eyebrow: 'Endorsements',
  title: 'What Colleagues Say',
  subtitle: 'Perspectives from engineering managers, teammates, and product collaborators.',
} as const;
