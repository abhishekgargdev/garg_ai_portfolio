import type { z } from 'zod';
import type { ResumeCountryCode, ResumeMode, ResumeTemplateKey } from '@/constants/resume';
import type {
  atsCheckItemSchema,
  atsCheckReportSchema,
  coverLetterInputSchema,
  duplicateResumeVersionSchema,
  generateContentInputSchema,
  jdAnalysisResultSchema,
  jdAnalyzeInputSchema,
  jdEvidenceSuggestionSchema,
  renderResumeInputSchema,
  resumeAchievementItemSchema,
  resumeBulletItemSchema,
  resumeCertificationItemSchema,
  resumeEducationItemSchema,
  resumeExperienceItemSchema,
  resumePersonalHeaderSchema,
  resumeProjectItemSchema,
  resumeSelectedContentSchema,
  resumeSkillGroupSchema,
  resumeStyleConfigSchema,
  resumeTargetInputSchema,
  setDefaultResumeSchema,
} from '@/lib/validators/resume';

export type ResumeTargetInput = z.infer<typeof resumeTargetInputSchema>;
export type JdAnalyzeInput = z.infer<typeof jdAnalyzeInputSchema>;
export type JdEvidenceSuggestion = z.infer<typeof jdEvidenceSuggestionSchema>;
export type JdAnalysisResult = z.infer<typeof jdAnalysisResultSchema>;
export type ResumeBulletItem = z.infer<typeof resumeBulletItemSchema>;
export type ResumeExperienceItem = z.infer<typeof resumeExperienceItemSchema>;
export type ResumeProjectItem = z.infer<typeof resumeProjectItemSchema>;
export type ResumeSkillGroup = z.infer<typeof resumeSkillGroupSchema>;
export type ResumeEducationItem = z.infer<typeof resumeEducationItemSchema>;
export type ResumeCertificationItem = z.infer<typeof resumeCertificationItemSchema>;
export type ResumeAchievementItem = z.infer<typeof resumeAchievementItemSchema>;
export type ResumePersonalHeader = z.infer<typeof resumePersonalHeaderSchema>;
export type ResumeSelectedContent = z.infer<typeof resumeSelectedContentSchema>;
export type ResumeStyleConfig = z.infer<typeof resumeStyleConfigSchema>;
export type GenerateContentInput = z.infer<typeof generateContentInputSchema>;
export type AtsCheckItem = z.infer<typeof atsCheckItemSchema>;
export type AtsCheckReport = z.infer<typeof atsCheckReportSchema>;
export type RenderResumeInput = z.infer<typeof renderResumeInputSchema>;
export type SetDefaultResumeInput = z.infer<typeof setDefaultResumeSchema>;
export type CoverLetterInput = z.infer<typeof coverLetterInputSchema>;
export type DuplicateResumeVersionInput = z.infer<typeof duplicateResumeVersionSchema>;

export interface ResumeVersionRecord {
  id: string;
  title: string;
  targetRole: string;
  company: string;
  country: ResumeCountryCode;
  mode: ResumeMode;
  jdText: string;
  jdUrl: string;
  jdAnalysis: JdAnalysisResult | null;
  selectedContent: ResumeSelectedContent;
  style: ResumeStyleConfig;
  templateKey: ResumeTemplateKey;
  pdfUrl: string;
  pdfPublicId: string;
  filename: string;
  matchScore: number;
  atsReport: AtsCheckReport | null;
  coverLetter: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RenderResumeJsonResponse {
  filename: string;
  mimeType: string;
  format: 'pdf' | 'docx' | 'txt';
  fileBase64: string;
  atsReport: AtsCheckReport;
  version: ResumeVersionRecord | null;
  cloudinaryUploaded: boolean;
}
