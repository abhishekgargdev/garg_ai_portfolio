import { z } from 'zod';
import { ARTICLE_CATEGORIES } from '@/constants/articles';
import { BEYOND_CATEGORIES } from '@/constants/beyond';
import {
  ACHIEVEMENT_CATEGORIES,
  EXPERIENCE_EMPLOYMENT_TYPES,
  TESTIMONIAL_RELATIONS,
} from '@/constants/credentials';
import { JOURNEY_MILESTONE_TYPES } from '@/constants/journey';
import { PROJECT_TYPES } from '@/constants/projects';
import { ADMIN_ROUTES } from '@/constants/routes';
import {
  SKILL_CATEGORY_ICON_OPTIONS,
  SKILL_ICON_DROPDOWN_OPTIONS,
} from '@/constants/skills';
import sampleAchievementsRaw from '@/data/samples/achievements.json';
import sampleArticlesRaw from '@/data/samples/articles.json';
import sampleBeyondRaw from '@/data/samples/beyond.json';
import sampleCertificationsRaw from '@/data/samples/certifications.json';
import sampleChatbotKnowledgeRaw from '@/data/samples/chatbot-knowledge.sample.json';
import sampleEducationRaw from '@/data/samples/education.json';
import sampleExperienceRaw from '@/data/samples/experience.json';
import sampleJourneyRaw from '@/data/samples/journey.json';
import sampleProjectsRaw from '@/data/samples/projects.json';
import sampleSkillsRaw from '@/data/samples/skills.json';
import sampleTestimonialsRaw from '@/data/samples/testimonials.json';
import { articleInputSchema } from '@/lib/validators/articles';
import { beyondItemSchema } from '@/lib/validators/beyond';
import { chatbotKnowledgeSchema } from '@/lib/validators/chatbot';
import {
  achievementItemSchema,
  certificationItemSchema,
  educationItemSchema,
  experienceItemSchema,
  testimonialItemSchema,
} from '@/lib/validators/credentials';
import { journeyItemSchema } from '@/lib/validators/journey';
import { projectInputSchema } from '@/lib/validators/projects';
import { skillCategoryInputSchema } from '@/lib/validators/skills';
import { profileSectionConfig } from '@/sections/configs/profile.section';
import type { SectionConfig } from '@/types/section';

export const blueprintItemSchema = z.object({
  title: z.string().min(2, 'Title must be at least 2 characters').max(140),
  subtitle: z.string().max(240).optional().default(''),
  category: z.enum(['architecture', 'engineering', 'ai-system', 'note']).default('architecture'),
  summary: z.string().min(10, 'Summary must be at least 10 characters').max(2000),
  tags: z.array(z.string().min(1).max(40)).max(12).default([]),
  featured: z.boolean().default(false),
  coverImage: z.string().url('Must be a valid URL').optional().or(z.literal('')).default(''),
  externalUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')).default(''),
});

export type BlueprintItemInput = z.infer<typeof blueprintItemSchema>;

const SECTION_MAP = new Map<string, SectionConfig>();

/**
 * Registers a section config into the generic CMS engine.
 */
export function registerSection<TSchema extends z.ZodTypeAny>(config: SectionConfig<TSchema>): void {
  SECTION_MAP.set(config.key.toLowerCase(), config as unknown as SectionConfig);
}

/**
 * Looks up a section configuration by key (strict allowlist prevents arbitrary collection access).
 */
export function getSectionConfig(sectionKey: string): SectionConfig | undefined {
  return SECTION_MAP.get(sectionKey.toLowerCase());
}

/**
 * Lists all registered sections in deterministic registration order.
 */
export function listSectionConfigs(): SectionConfig[] {
  return Array.from(SECTION_MAP.values());
}

// 1. Profile, About, Career Clock & Home Layout
registerSection(profileSectionConfig);

// 2. Journey Timeline
registerSection({
  key: 'journey',
  label: 'Journey',
  singularLabel: 'Milestone',
  description: 'Manage career story chapters, formative milestones, and visual timeline entries.',
  group: 'content',
  adminPath: ADMIN_ROUTES.JOURNEY,
  zodSchema: journeyItemSchema.omit({ id: true }),
  titleField: 'title',
  subtitleField: 'period',
  fields: [
    { name: 'period', label: 'Period', type: 'text', placeholder: '2024 – Present', required: true, showInTable: true },
    { name: 'title', label: 'Milestone Title', type: 'text', placeholder: 'Leading Production AI Systems', required: true, showInTable: true },
    {
      name: 'milestoneType',
      label: 'Milestone Type',
      type: 'select',
      required: true,
      showInTable: true,
      options: JOURNEY_MILESTONE_TYPES.map((value) => ({ label: value, value })),
    },
    { name: 'story', label: 'Story (Markdown)', type: 'markdown', required: true },
    { name: 'tags', label: 'Tags', type: 'tags', placeholder: 'Add tag and press Enter' },
    {
      name: 'image',
      label: 'Milestone Photo (Optional)',
      type: 'image-meta',
      folder: 'journey',
      hint: 'Upload a photo to Cloudinary (with framing adjust), then customize its alt text and caption.',
    },
  ],
  sampleJson: sampleJourneyRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Draft a concise, factual career journey milestone matching { period, title, milestoneType, story, tags, image }. Never invent dates or metrics; mark uncertain items with TODO-VERIFY.',
});

// 3. Beyond the Code
registerSection({
  key: 'beyond',
  label: 'Beyond the Code',
  singularLabel: 'Hobby / Story',
  description: 'Manage personal pursuits, photography, community talks, and creative interests.',
  group: 'content',
  adminPath: ADMIN_ROUTES.BEYOND,
  zodSchema: beyondItemSchema.omit({ id: true }),
  titleField: 'title',
  subtitleField: 'category',
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true, showInTable: true },
    {
      name: 'category',
      label: 'Category',
      type: 'select',
      required: true,
      showInTable: true,
      options: BEYOND_CATEGORIES.map((value) => ({ label: value, value })),
    },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'link', label: 'Reference Link', type: 'url', placeholder: 'https://...' },
    { name: 'featured', label: 'Featured', type: 'switch', showInTable: true },
    {
      name: 'images',
      label: 'Gallery Photos',
      type: 'repeater',
      required: true,
      itemLabelField: 'alt',
      hint: 'Upload photos directly to Cloudinary, adjust framing, and reorder gallery slides.',
      defaultItem: {
        url: '',
        publicId: '',
        alt: '',
        caption: '',
        aspectRatio: 'landscape',
      },
      subFields: [
        {
          name: 'url',
          label: 'Photo',
          type: 'image',
          folder: 'beyond',
          required: true,
        },
        {
          name: 'alt',
          label: 'Alt Text',
          type: 'text',
          placeholder: 'Describe this photo for accessibility',
          required: true,
        },
        {
          name: 'caption',
          label: 'Caption',
          type: 'text',
          placeholder: 'Short editorial caption (optional)',
        },
        {
          name: 'aspectRatio',
          label: 'Aspect Ratio',
          type: 'select',
          required: true,
          options: [
            { label: 'Landscape (4:3)', value: 'landscape' },
            { label: 'Wide (16:10)', value: 'wide' },
            { label: 'Square (1:1)', value: 'square' },
            { label: 'Portrait (3:4)', value: 'portrait' },
          ],
        },
      ],
    },
  ],
  sampleJson: sampleBeyondRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Draft a personal Beyond-the-Code entry matching { title, category, description, link, featured, images }. Keep copy authentic and grounded.',
});

// 4. Experience
registerSection({
  key: 'experience',
  label: 'Experience',
  singularLabel: 'Role',
  description: 'Manage work history, promotions, impact achievements, and linked projects.',
  group: 'content',
  adminPath: ADMIN_ROUTES.EXPERIENCE,
  zodSchema: experienceItemSchema.omit({ id: true }),
  titleField: 'role',
  subtitleField: 'company',
  fields: [
    { name: 'company', label: 'Company', type: 'text', required: true, showInTable: true },
    { name: 'role', label: 'Role / Title', type: 'text', required: true, showInTable: true },
    {
      name: 'employmentType',
      label: 'Employment Type',
      type: 'select',
      required: true,
      showInTable: true,
      options: EXPERIENCE_EMPLOYMENT_TYPES.map((value) => ({ label: value, value })),
    },
    { name: 'location', label: 'Location', type: 'text', required: true },
    { name: 'start', label: 'Start Date (ISO)', type: 'text', placeholder: '2023-06-01', required: true, showInTable: true },
    {
      name: 'end',
      label: 'End Date (optional — leave empty for current role)',
      type: 'text',
      placeholder: 'Leave empty if current',
      hint: 'Leave blank, null, or "Present" while currently working at this company.',
    },
    { name: 'summary', label: 'Role Summary', type: 'textarea', required: true },
    { name: 'achievements', label: 'Key Achievements', type: 'tags', required: true },
    { name: 'companyUrl', label: 'Company URL', type: 'url' },
    { name: 'logo', label: 'Company Logo', type: 'image', folder: 'experience' },
    { name: 'technologies', label: 'Technologies (JSON)', type: 'json' },
    { name: 'promotions', label: 'Promotions (JSON)', type: 'json' },
  ],
  sampleJson: sampleExperienceRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Structure a work experience record matching { company, role, employmentType, location, start, end, summary, achievements, technologies, promotions, companyUrl }. Never invent metrics.',
});

// 5. Education
registerSection({
  key: 'education',
  label: 'Education',
  singularLabel: 'Degree',
  description: 'Manage degrees, universities, grades, and relevant coursework.',
  group: 'content',
  adminPath: ADMIN_ROUTES.EDUCATION,
  zodSchema: educationItemSchema.omit({ id: true }),
  titleField: 'degree',
  subtitleField: 'institution',
  fields: [
    { name: 'institution', label: 'Institution', type: 'text', required: true, showInTable: true },
    { name: 'degree', label: 'Degree', type: 'text', required: true, showInTable: true },
    { name: 'field', label: 'Field of Study', type: 'text', required: true, showInTable: true },
    { name: 'start', label: 'Start Date (ISO)', type: 'text', required: true },
    { name: 'end', label: 'End Date (ISO)', type: 'text' },
    { name: 'grade', label: 'Grade / GPA', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'coursework', label: 'Coursework', type: 'tags' },
    { name: 'logo', label: 'Institution Logo', type: 'image', folder: 'education' },
  ],
  sampleJson: sampleEducationRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Structure an education entry matching { institution, degree, field, start, end, grade, description, coursework }.',
});

// 6. Projects
registerSection({
  key: 'projects',
  label: 'Projects',
  singularLabel: 'Project',
  description: 'Manage live production and personal case studies, architecture notes, metrics, and galleries.',
  group: 'content',
  adminPath: ADMIN_ROUTES.PROJECTS,
  zodSchema: projectInputSchema,
  titleField: 'title',
  subtitleField: 'tagline',
  fields: [
    { name: 'title', label: 'Project Title', type: 'text', required: true, showInTable: true },
    { name: 'slug', label: 'URL Slug', type: 'text', required: true, showInTable: true },
    {
      name: 'type',
      label: 'Project Type',
      type: 'select',
      required: true,
      showInTable: true,
      options: PROJECT_TYPES.map((value) => ({ label: value, value })),
    },
    { name: 'tagline', label: 'Tagline', type: 'text', required: true },
    { name: 'featured', label: 'Featured', type: 'switch', showInTable: true },
    { name: 'startDate', label: 'Start Date', type: 'text', placeholder: '2025-01', required: true },
    { name: 'endDate', label: 'End Date', type: 'text', placeholder: 'Present or YYYY-MM' },
    { name: 'company', label: 'Company', type: 'text' },
    { name: 'clientOrDomain', label: 'Client / Domain', type: 'text' },
    { name: 'projectUrl', label: 'Live URL', type: 'url' },
    { name: 'repoUrl', label: 'Repository URL', type: 'url' },
    { name: 'tags', label: 'Tags', type: 'tags' },
    { name: 'overview', label: 'Overview (Markdown)', type: 'markdown' },
    { name: 'problemStatement', label: 'Problem Statement', type: 'textarea' },
    { name: 'myRole', label: 'My Role', type: 'text' },
    { name: 'cover', label: 'Cover Asset (JSON)', type: 'json', required: true },
    { name: 'techStack', label: 'Tech Stack (JSON)', type: 'json' },
    { name: 'metrics', label: 'Impact Metrics (JSON)', type: 'json' },
  ],
  sampleJson: sampleProjectsRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Draft a structured portfolio project case study matching projectInputSchema. Never invent metrics; mark unverified numbers with TODO-VERIFY.',
});

// 7. Skills
registerSection({
  key: 'skills',
  label: 'Toolkit (Skills)',
  singularLabel: 'Skill Category',
  description:
    'Manage categorized technical skills, proficiency levels (1-5), years used, and supported Simple Icons keys.',
  group: 'content',
  adminPath: ADMIN_ROUTES.SKILLS,
  zodSchema: skillCategoryInputSchema,
  titleField: 'name',
  subtitleField: 'icon',
  fields: [
    {
      name: 'name',
      label: 'Category Name',
      type: 'text',
      placeholder: 'e.g., AI & LLM Engineering',
      required: true,
      showInTable: true,
    },
    {
      name: 'icon',
      label: 'Category Icon',
      type: 'select',
      required: true,
      showInTable: true,
      options: [...SKILL_CATEGORY_ICON_OPTIONS],
    },
    {
      name: 'referenceIconKey',
      label: 'Supported Skill Icon Keys (Reference Dropdown)',
      type: 'select',
      placeholder: 'Browse all supported skill iconKey values',
      hint: 'Use any of these exact keys for skill.iconKey in the Skills JSON array below. Unknown keys fall back to the generic chip icon.',
      options: SKILL_ICON_DROPDOWN_OPTIONS,
    },
    {
      name: 'order',
      label: 'Display Order',
      type: 'number',
      placeholder: '0',
      showInTable: true,
    },
    {
      name: 'skills',
      label: 'Skills List (JSON)',
      type: 'json',
      required: true,
      hint: 'Array of { name, iconKey, level (1-5), yearsUsed, featured }. Supported iconKey values are listed in the dropdown above.',
    },
  ],
  sampleJson: sampleSkillsRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'You are helping Abhishek Garg (Senior AI / Full Stack Engineer) structure a Skills category. Output JSON matching { name: string, icon: string, order: number, skills: [{ name: string, iconKey: string, level: 1-5, yearsUsed: number, featured: boolean }] }. Only include skills grounded in the provided notes.',
});

// 8. Achievements
registerSection({
  key: 'achievements',
  label: 'Achievements',
  singularLabel: 'Achievement',
  description: 'Manage awards, engineering milestones, speaking honors, and measurable highlights.',
  group: 'content',
  adminPath: ADMIN_ROUTES.ACHIEVEMENTS,
  zodSchema: achievementItemSchema.omit({ id: true }),
  titleField: 'title',
  subtitleField: 'category',
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true, showInTable: true },
    {
      name: 'category',
      label: 'Category',
      type: 'select',
      required: true,
      showInTable: true,
      options: ACHIEVEMENT_CATEGORIES.map((value) => ({ label: value, value })),
    },
    { name: 'date', label: 'Date (ISO)', type: 'text', required: true, showInTable: true },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'link', label: 'Proof / Reference URL', type: 'url' },
    { name: 'image', label: 'Badge / Photo', type: 'image', folder: 'achievements' },
    { name: 'metric', label: 'Highlight Metric (JSON)', type: 'json' },
  ],
  sampleJson: sampleAchievementsRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Draft a factual achievement entry matching { title, category, date, description, metric, link }.',
});

// 9. Certifications
registerSection({
  key: 'certifications',
  label: 'Certifications',
  singularLabel: 'Certification',
  description: 'Manage cloud, AI, and engineering credentials with verification URLs and badges.',
  group: 'content',
  adminPath: ADMIN_ROUTES.CERTIFICATIONS,
  zodSchema: certificationItemSchema.omit({ id: true }),
  titleField: 'title',
  subtitleField: 'issuer',
  fields: [
    { name: 'title', label: 'Credential Title', type: 'text', required: true, showInTable: true },
    { name: 'issuer', label: 'Issuer', type: 'text', required: true, showInTable: true },
    { name: 'issueDate', label: 'Issue Date (ISO)', type: 'text', required: true, showInTable: true },
    { name: 'expiryDate', label: 'Expiry Date (ISO)', type: 'text' },
    { name: 'credentialId', label: 'Credential ID', type: 'text' },
    { name: 'credentialUrl', label: 'Verification URL', type: 'url' },
    { name: 'skills', label: 'Validated Skills', type: 'tags' },
    { name: 'issuerLogo', label: 'Issuer Logo', type: 'image', folder: 'certifications' },
    { name: 'image', label: 'Certificate Image', type: 'image', folder: 'certifications' },
  ],
  sampleJson: sampleCertificationsRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Structure a certification entry matching { title, issuer, issueDate, expiryDate, credentialId, credentialUrl, skills }.',
});

// 10. Testimonials
registerSection({
  key: 'testimonials',
  label: 'Testimonials',
  singularLabel: 'Testimonial',
  description: 'Manage colleague, manager, and client endorsements with ratings and LinkedIn links.',
  group: 'content',
  adminPath: ADMIN_ROUTES.TESTIMONIALS,
  zodSchema: testimonialItemSchema.omit({ id: true }),
  titleField: 'name',
  subtitleField: 'company',
  fields: [
    { name: 'name', label: 'Author Name', type: 'text', required: true, showInTable: true },
    { name: 'role', label: 'Role', type: 'text', required: true, showInTable: true },
    { name: 'company', label: 'Company', type: 'text', required: true, showInTable: true },
    {
      name: 'relation',
      label: 'Relationship',
      type: 'select',
      required: true,
      options: TESTIMONIAL_RELATIONS.map((value) => ({ label: value, value })),
    },
    { name: 'rating', label: 'Rating (1–5)', type: 'number', required: true },
    { name: 'quote', label: 'Endorsement Quote', type: 'textarea', required: true },
    { name: 'linkedinUrl', label: 'LinkedIn Profile URL', type: 'url' },
    { name: 'avatar', label: 'Avatar Image', type: 'image', folder: 'testimonials' },
    { name: 'featured', label: 'Featured', type: 'switch', showInTable: true },
  ],
  sampleJson: sampleTestimonialsRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'Format a verified testimonial matching { name, role, company, relation, rating, quote, linkedinUrl, featured }. Never fabricate quotes.',
});

// 11. Articles
registerSection({
  key: 'articles',
  label: 'Articles',
  singularLabel: 'Article',
  description:
    'Publish technical articles and LinkedIn write-ups with Markdown, auto reading time, SEO metadata, and RSS syndication.',
  group: 'content',
  adminPath: ADMIN_ROUTES.ARTICLES,
  zodSchema: articleInputSchema,
  titleField: 'title',
  subtitleField: 'category',
  fields: [
    {
      name: 'title',
      label: 'Title',
      type: 'text',
      placeholder: 'e.g., Fault-Tolerant LLM Gateways in Node.js',
      required: true,
      showInTable: true,
    },
    {
      name: 'slug',
      label: 'URL Slug',
      type: 'text',
      placeholder: 'fault-tolerant-llm-gateways',
      required: true,
      showInTable: true,
    },
    {
      name: 'category',
      label: 'Category',
      type: 'select',
      required: true,
      showInTable: true,
      options: ARTICLE_CATEGORIES.map((category) => ({ label: category, value: category })),
    },
    {
      name: 'excerpt',
      label: 'Excerpt',
      type: 'textarea',
      placeholder: 'Short 1-2 sentence summary shown on article cards and RSS...',
      required: true,
    },
    {
      name: 'coverImage',
      label: 'Cover Image',
      type: 'image',
      folder: 'articles',
    },
    {
      name: 'contentMarkdown',
      label: 'Article Body (Markdown)',
      type: 'markdown',
      required: true,
    },
    {
      name: 'tags',
      label: 'Tags',
      type: 'tags',
      placeholder: 'Add tag and press Enter',
    },
    {
      name: 'publishedAt',
      label: 'Published At (ISO Date)',
      type: 'text',
      placeholder: '2026-02-18T09:00:00.000Z',
      required: true,
      showInTable: true,
    },
    {
      name: 'linkedinUrl',
      label: 'LinkedIn Discussion URL',
      type: 'url',
      placeholder: 'https://www.linkedin.com/pulse/...',
    },
  ],
  sampleJson: sampleArticlesRaw as Record<string, unknown>[],
  aiPromptTemplate:
    'You are helping Abhishek Garg (Senior AI / Full Stack Engineer) draft a technical engineering article. Output JSON matching { title, slug, excerpt, category, tags, contentMarkdown, publishedAt, linkedinUrl }. Never invent career metrics; mark uncertain details with TODO-VERIFY.',
});

// 12. Section Blueprints (Generic Section Engine reference)
registerSection({
  key: 'blueprints',
  label: 'Section Blueprints',
  singularLabel: 'Blueprint',
  description:
    'Foundation reference collection demonstrating the config-driven SectionManager, JSON import/export, versioning, and AI Suggest pipeline.',
  group: 'automation',
  zodSchema: blueprintItemSchema,
  titleField: 'title',
  subtitleField: 'subtitle',
  fields: [
    {
      name: 'title',
      label: 'Title',
      type: 'text',
      placeholder: 'e.g., Multi-Provider AI Router',
      required: true,
      showInTable: true,
    },
    {
      name: 'subtitle',
      label: 'Subtitle',
      type: 'text',
      placeholder: 'Short one-line context',
      showInTable: true,
    },
    {
      name: 'category',
      label: 'Category',
      type: 'select',
      required: true,
      showInTable: true,
      options: [
        { label: 'Architecture', value: 'architecture' },
        { label: 'Engineering', value: 'engineering' },
        { label: 'AI System', value: 'ai-system' },
        { label: 'Note', value: 'note' },
      ],
    },
    {
      name: 'summary',
      label: 'Summary (Markdown)',
      type: 'markdown',
      placeholder: 'Describe the architecture, outcomes, and key design trade-offs...',
      required: true,
    },
    {
      name: 'tags',
      label: 'Tags',
      type: 'tags',
      placeholder: 'Add technology or topic tag and press Enter',
    },
    {
      name: 'coverImage',
      label: 'Cover Image',
      type: 'image',
      folder: 'blueprints',
    },
    {
      name: 'externalUrl',
      label: 'Reference URL',
      type: 'url',
      placeholder: 'https://...',
    },
    {
      name: 'featured',
      label: 'Featured Item',
      type: 'switch',
    },
  ],
  sampleJson: [
    {
      title: 'PostForge AI — Portfolio System Architecture',
      subtitle: 'Next.js App Router, MongoDB, Upstash Redis, and multi-provider AI routing',
      category: 'architecture',
      summary:
        'Layered Route Handler -> Service -> Repository architecture powering Abhishek Garg’s portfolio, Resume Studio, and grounded AI assistant.',
      tags: ['Next.js', 'TypeScript', 'MongoDB', 'Redis'],
      featured: true,
      coverImage: '',
      externalUrl: 'https://abhishek-garg-portfolio-pearl.vercel.app',
      status: 'published',
      visible: true,
      order: 0,
    },
  ],
  aiPromptTemplate:
    'You are helping Abhishek Garg (Senior AI / Full Stack Engineer) draft a concise, impact-oriented portfolio entry. Extract structured JSON matching keys: title (string), subtitle (string), category ("architecture" | "engineering" | "ai-system" | "note"), summary (markdown string), tags (string[]), featured (boolean), coverImage (string, leave empty if unknown), externalUrl (string, leave empty if unknown). Do not invent metrics or facts not present in the notes; mark uncertain items with TODO-VERIFY.',
});

// 13. Chatbot FAQs
registerSection({
  key: 'chatbot-knowledge',
  label: 'Chatbot FAQs',
  singularLabel: 'FAQ Entry',
  description:
    'Manage curated public Q&A entries used to ground the Portfolio Chatbot alongside live portfolio sections.',
  group: 'engage',
  adminPath: ADMIN_ROUTES.CHATS_KNOWLEDGE,
  zodSchema: chatbotKnowledgeSchema,
  titleField: 'question',
  subtitleField: 'answer',
  fields: [
    {
      name: 'question',
      label: 'Visitor Question',
      type: 'text',
      placeholder: 'e.g., What is Abhishek’s core tech stack?',
      required: true,
      showInTable: true,
    },
    {
      name: 'answer',
      label: 'Grounded Answer',
      type: 'textarea',
      placeholder: 'Concise, factual answer (mark unverified items with TODO-VERIFY)...',
      required: true,
      showInTable: true,
    },
    {
      name: 'tags',
      label: 'Topic Tags',
      type: 'tags',
      placeholder: 'Add keyword tag and press Enter',
    },
    {
      name: 'active',
      label: 'Active in Chatbot',
      type: 'switch',
    },
  ],
  sampleJson: (sampleChatbotKnowledgeRaw as Record<string, unknown>[]).map((item, idx) => ({
    ...item,
    status: 'published',
    visible: true,
    order: idx,
  })),
  aiPromptTemplate:
    'You are helping Abhishek Garg (Senior AI / Full Stack Engineer) write a clear, factual FAQ entry for his Portfolio Chatbot. Output JSON matching { question: string, answer: string, tags: string[], active: true, visibility: "public" }. Keep answers concise (under 90 words), grounded strictly in the provided notes, and mark any unverified facts with TODO-VERIFY.',
});
