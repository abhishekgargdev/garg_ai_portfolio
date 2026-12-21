import { z } from 'zod';
import {
  RESUME_COUNTRIES,
  RESUME_DEFAULT_SECTION_ORDER,
  RESUME_EU_STYLES,
  RESUME_EXPORT_FORMATS,
  RESUME_FONT_SIZES,
  RESUME_MARGINS,
  RESUME_MODES,
  RESUME_SECTION_KEYS,
  RESUME_SENIORITIES,
  RESUME_TEMPLATES,
} from '@/constants/resume';

export const resumeTargetInputSchema = z.object({
  mode: z.enum(RESUME_MODES).default('general'),
  targetJobTitle: z.string().trim().min(2, 'Target job title is required').max(140),
  company: z.string().trim().max(120).optional().default(''),
  country: z.enum(RESUME_COUNTRIES).default('india'),
  seniority: z.enum(RESUME_SENIORITIES).default('senior'),
  yearsOfExperience: z.coerce.number().min(0).max(40).default(4),
  pageLimit: z.union([z.literal(1), z.literal(2)]).default(1),
  roleTemplateId: z.string().trim().max(80).optional().default(''),
  euStyle: z.enum(RESUME_EU_STYLES).optional().default('standard'),
  jdText: z.string().trim().max(25_000).optional().default(''),
  jdUrl: z.string().trim().max(1000).optional().default(''),
});

export const jdAnalyzeInputSchema = z.object({
  jdText: z.string().trim().max(25_000).optional().default(''),
  jdUrl: z.string().trim().max(1000).optional().default(''),
  targetJobTitle: z.string().trim().max(140).optional().default(''),
  company: z.string().trim().max(120).optional().default(''),
  country: z.enum(RESUME_COUNTRIES).optional().default('india'),
});

export const jdEvidenceSuggestionSchema = z.object({
  keyword: z.string().trim().min(1).max(120),
  evidenceSource: z.string().trim().min(1).max(300),
});

export const jdAnalysisResultSchema = z.object({
  cleanedJdText: z.string().default(''),
  extractedRole: z.string().default(''),
  extractedCompany: z.string().default(''),
  seniority: z.string().default(''),
  requiredSkills: z.array(z.string()).default([]),
  niceToHaves: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  matchScore: z.number().min(0).max(100).default(0),
  matchedKeywords: z.array(z.string()).default([]),
  missingWithEvidence: z.array(jdEvidenceSuggestionSchema).default([]),
  missingSkills: z.array(z.string()).default([]),
});

export const resumeBulletItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  text: z.string().trim().min(2).max(500),
  originalText: z.string().trim().max(500).optional().default(''),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
});

export const resumeExperienceItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  company: z.string().trim().min(1).max(140),
  role: z.string().trim().min(1).max(140),
  location: z.string().trim().max(120).optional().default(''),
  startDate: z.string().trim().min(2).max(40),
  endDate: z.string().trim().max(40).nullable().default(null),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
  bullets: z.array(resumeBulletItemSchema).default([]),
});

export const resumeProjectItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(140),
  tagline: z.string().trim().max(260).optional().default(''),
  url: z.string().trim().max(300).optional().default(''),
  techStack: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  bullets: z.array(resumeBulletItemSchema).default([]),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
});

export const resumeSkillGroupSchema = z.object({
  id: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(100),
  items: z.array(z.string().trim().min(1).max(80)).default([]),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
});

export const resumeEducationItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  institution: z.string().trim().min(1).max(160),
  degree: z.string().trim().min(1).max(140),
  field: z.string().trim().max(140).optional().default(''),
  startDate: z.string().trim().max(40).optional().default(''),
  endDate: z.string().trim().max(40).nullable().default(null),
  grade: z.string().trim().max(60).optional().default(''),
  honors: z.array(z.string().trim().min(1).max(300)).optional().default([]),
  selected: z.boolean().default(true),
});

export const resumeCertificationItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  issuer: z.string().trim().min(1).max(120),
  issueDate: z.string().trim().max(40).optional().default(''),
  credentialUrl: z.string().trim().max(300).optional().default(''),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
});

export const resumeAchievementItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).optional().default(''),
  metric: z.string().trim().max(80).optional().default(''),
  date: z.string().trim().max(40).optional().default(''),
  selected: z.boolean().default(true),
  relevanceScore: z.number().min(0).max(100).default(50),
});

export const resumePersonalHeaderSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  headline: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  location: z.string().trim().max(120).optional().default(''),
  linkedinUrl: z.string().trim().max(260).optional().default(''),
  githubUrl: z.string().trim().max(260).optional().default(''),
  portfolioUrl: z.string().trim().max(260).optional().default(''),
  nationality: z.string().trim().max(80).optional().default(''),
  visaStatus: z.string().trim().max(100).optional().default(''),
  includeRefereesLine: z.boolean().optional().default(false),
  includePhoto: z.boolean().optional().default(false),
  photoUrl: z.string().trim().max(400).optional().default(''),
});

export const resumeSelectedContentSchema = z.object({
  header: resumePersonalHeaderSchema,
  summary: z.string().trim().max(1200).default(''),
  experiences: z.array(resumeExperienceItemSchema).default([]),
  projects: z.array(resumeProjectItemSchema).default([]),
  skills: z.array(resumeSkillGroupSchema).default([]),
  education: z.array(resumeEducationItemSchema).default([]),
  certifications: z.array(resumeCertificationItemSchema).default([]),
  achievements: z.array(resumeAchievementItemSchema).optional().default([]),
  matchedKeywords: z.array(z.string().trim().min(1).max(80)).max(35).default([]),
});

export const resumeStyleConfigSchema = z.object({
  templateKey: z.enum(RESUME_TEMPLATES).default('classic'),
  fontSize: z.enum(RESUME_FONT_SIZES).default('md'),
  margins: z.enum(RESUME_MARGINS).default('normal'),
  sectionOrder: z.array(z.enum(RESUME_SECTION_KEYS)).min(1).default(RESUME_DEFAULT_SECTION_ORDER),
  showKeywordsSection: z.boolean().default(true),
  euStyle: z.enum(RESUME_EU_STYLES).optional().default('standard'),
});

export const generateContentInputSchema = z.object({
  target: resumeTargetInputSchema,
  jdAnalysis: jdAnalysisResultSchema.nullable().optional().default(null),
  addedEvidenceKeywords: z.array(z.string().trim().min(1).max(100)).max(30).optional().default([]),
  rewriteWithAi: z.boolean().optional().default(true),
});

export const atsCheckItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: z.enum(['pass', 'warn', 'fail']),
  detail: z.string(),
});

export const atsCheckReportSchema = z.object({
  score: z.number().min(0).max(100),
  textSelectable: z.boolean(),
  extractedCharacterCount: z.number().int().min(0),
  extractedWordCount: z.number().int().min(0),
  detectedHeadings: z.array(z.string()),
  missingExpectedHeadings: z.array(z.string()),
  layoutRetentionPct: z.number().min(0).max(100),
  keywordCoveragePct: z.number().min(0).max(100),
  estimatedPages: z.number().int().min(1),
  dateFormatConsistent: z.boolean(),
  checks: z.array(atsCheckItemSchema),
});

export const renderResumeInputSchema = z.object({
  title: z.string().trim().max(180).optional().default(''),
  target: resumeTargetInputSchema,
  jdAnalysis: jdAnalysisResultSchema.nullable().optional().default(null),
  selectedContent: resumeSelectedContentSchema,
  style: resumeStyleConfigSchema,
  format: z.enum(RESUME_EXPORT_FORMATS).optional().default('pdf'),
  saveVersion: z.boolean().optional().default(false),
  download: z.boolean().optional().default(false),
});

export const setDefaultResumeSchema = z.object({
  versionId: z.string().trim().min(1, 'versionId is required'),
});

export const coverLetterInputSchema = z.object({
  versionId: z.string().trim().min(1, 'versionId is required'),
  tone: z.enum(['confident', 'concise', 'warm']).optional().default('confident'),
  customNotes: z.string().trim().max(600).optional().default(''),
});

export const duplicateResumeVersionSchema = z.object({
  versionId: z.string().trim().min(1, 'versionId is required'),
  title: z.string().trim().max(180).optional(),
});
