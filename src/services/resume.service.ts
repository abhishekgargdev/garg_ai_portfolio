import { z } from 'zod';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import {
  RESUME_DEFAULT_SECTION_ORDER,
  RESUME_ROLE_TEMPLATES,
  type ResumeCountryCode,
  type ResumeExportFormat,
} from '@/constants/resume';
import { API_ROUTES } from '@/constants/routes';
import { generate } from '@/lib/ai';
import { deleteAsset, uploadAsset } from '@/lib/cloudinary';
import { isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  buildResumeFilename,
  fetchAndCleanJobDescriptionUrl,
  getCountryRule,
  renderResumeDocxBuffer,
  renderResumePdfBuffer,
  renderResumePlainText,
  runAtsCheck,
} from '@/lib/resume';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { profileRepository } from '@/repositories/profile.repository';
import { resumeRepository } from '@/repositories/resume.repository';
import { aboutService } from '@/services/about.service';
import { credentialsService } from '@/services/credentials.service';
import { profileService } from '@/services/profile.service';
import { projectsService } from '@/services/projects.service';
import { invalidateSectionPublicCaches } from '@/services/section.service';
import { skillsService } from '@/services/skills.service';
import { extractReferrerHost, isBotUserAgent } from '@/services/tracking.service';
import type { AboutData } from '@/types/about';
import type {
  AchievementItemData,
  CertificationItemData,
  EducationItemData,
  ExperienceItemData,
} from '@/types/credentials';
import type { ProfileData } from '@/types/profile';
import type { ProjectData } from '@/types/projects';
import type {
  AtsCheckReport,
  CoverLetterInput,
  GenerateContentInput,
  JdAnalysisResult,
  JdAnalyzeInput,
  JdEvidenceSuggestion,
  RenderResumeInput,
  ResumeAchievementItem,
  ResumeBulletItem,
  ResumeCertificationItem,
  ResumeEducationItem,
  ResumeExperienceItem,
  ResumeProjectItem,
  ResumeSelectedContent,
  ResumeSkillGroup,
  ResumeStyleConfig,
  ResumeVersionRecord,
} from '@/types/resume';
import type { SkillCategoryData } from '@/types/skills';

export interface PublicResumeDocumentPayload {
  content: ResumeSelectedContent;
  style: ResumeStyleConfig;
  country: ResumeCountryCode;
  filename: string;
}

function defaultPublicStyleConfig(): ResumeStyleConfig {
  return {
    templateKey: 'classic',
    fontSize: 'md',
    margins: 'normal',
    sectionOrder: RESUME_DEFAULT_SECTION_ORDER,
    showKeywordsSection: true,
    euStyle: 'standard',
  };
}

export interface PortfolioEvidenceBundle {
  profile: ProfileData;
  about: AboutData;
  experiences: ExperienceItemData[];
  education: EducationItemData[];
  projects: ProjectData[];
  skills: SkillCategoryData[];
  certifications: CertificationItemData[];
  achievements: AchievementItemData[];
}

const aiJdExtractionSchema = z.object({
  extractedRole: z.string().default(''),
  extractedCompany: z.string().default(''),
  seniority: z.string().default('senior'),
  requiredSkills: z.array(z.string()).default([]),
  niceToHaves: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
});

const aiRewriteResponseSchema = z.object({
  summary: z.string().min(20).max(900),
  experienceRewrites: z
    .array(
      z.object({
        experienceId: z.string(),
        bullets: z.array(
          z.object({
            bulletId: z.string(),
            text: z.string().min(8).max(420),
          }),
        ),
      }),
    )
    .default([]),
  projectRewrites: z
    .array(
      z.object({
        projectId: z.string(),
        bullets: z.array(
          z.object({
            bulletId: z.string(),
            text: z.string().min(8).max(420),
          }),
        ),
      }),
    )
    .default([]),
});

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasKeywordInCorpus(corpus: string, keyword: string): boolean {
  const normKw = normalizeToken(keyword);
  if (!normKw || normKw.length < 2) return false;
  if (normKw.includes(' ')) {
    return corpus.includes(normKw);
  }
  const regex = new RegExp(`(^|\\s)${escapeRegExp(normKw)}(\\s|$)`, 'i');
  return regex.test(corpus);
}

/**
 * Classifies extracted JD keywords strictly against Abhishek's verified portfolio data.
 * Guarantees that unverified skills are NEVER suggested as matched or silently added.
 */
export interface EvidenceClassificationInput {
  profile: { headline: string; roles: string[] };
  about: { summary: string };
  experiences: Array<{
    company: string;
    role: string;
    summary: string;
    achievements: string[];
    technologies: Array<{ name: string }>;
  }>;
  projects: Array<{
    title: string;
    tagline: string;
    overview: string;
    techStack: Array<{ name: string }>;
    tags: string[];
    keyFeatures: string[];
    responsibilities: string[];
  }>;
  skills: Array<{
    skills: Array<{ name: string }>;
  }>;
  certifications: Array<{
    title: string;
    issuer: string;
    skills: string[];
  }>;
  achievements: Array<{
    title: string;
    description: string;
  }>;
}

export function classifyJdKeywordsAgainstEvidence(
  extracted: {
    requiredSkills: string[];
    niceToHaves: string[];
    keywords: string[];
  },
  evidence: EvidenceClassificationInput,
): {
  matchedKeywords: string[];
  missingWithEvidence: JdEvidenceSuggestion[];
  missingSkills: string[];
  matchScore: number;
} {
  const directSkillNames = new Set<string>();
  for (const cat of evidence.skills) {
    for (const sk of cat.skills) {
      directSkillNames.add(normalizeToken(sk.name));
    }
  }

  const evidenceSources: Array<{ label: string; corpus: string }> = [
    {
      label: 'Profile & Headline',
      corpus: normalizeToken(
        `${evidence.profile.headline} ${evidence.profile.roles.join(' ')} ${evidence.about.summary}`,
      ),
    },
    ...evidence.experiences.map((exp) => ({
      label: `Experience: ${exp.role} at ${exp.company}`,
      corpus: normalizeToken(
        `${exp.role} ${exp.summary} ${exp.achievements.join(' ')} ${exp.technologies.map((t) => t.name).join(' ')}`,
      ),
    })),
    ...evidence.projects.map((proj) => ({
      label: `Project: ${proj.title}`,
      corpus: normalizeToken(
        `${proj.title} ${proj.tagline} ${proj.overview} ${proj.techStack.map((t) => t.name).join(' ')} ${proj.tags.join(' ')} ${proj.keyFeatures.join(' ')} ${proj.responsibilities.join(' ')}`,
      ),
    })),
    ...evidence.certifications.map((cert) => ({
      label: `Certification: ${cert.title}`,
      corpus: normalizeToken(`${cert.title} ${cert.issuer} ${cert.skills.join(' ')}`),
    })),
    ...evidence.achievements.map((ach) => ({
      label: `Achievement: ${ach.title}`,
      corpus: normalizeToken(`${ach.title} ${ach.description}`),
    })),
  ];

  const allCandidates = Array.from(
    new Map(
      [...extracted.requiredSkills, ...extracted.keywords, ...extracted.niceToHaves]
        .map((k) => k.trim())
        .filter((k) => k.length > 1)
        .map((k) => [normalizeToken(k), k]),
    ).values(),
  );

  const matchedKeywords: string[] = [];
  const missingWithEvidence: JdEvidenceSuggestion[] = [];
  const missingSkills: string[] = [];

  for (const kw of allCandidates) {
    const norm = normalizeToken(kw);
    const inDirectSkills =
      directSkillNames.has(norm) ||
      Array.from(directSkillNames).some((s) => s.includes(norm) || norm.includes(s));

    if (inDirectSkills) {
      matchedKeywords.push(kw);
      continue;
    }

    const foundSource = evidenceSources.find((src) => hasKeywordInCorpus(src.corpus, kw));
    if (foundSource) {
      missingWithEvidence.push({
        keyword: kw,
        evidenceSource: foundSource.label,
      });
    } else {
      missingSkills.push(kw);
    }
  }

  // Score gives stronger weight to required skills
  const requiredPool = extracted.requiredSkills.length > 0 ? extracted.requiredSkills : allCandidates;
  let requiredHits = 0;
  for (const req of requiredPool) {
    const norm = normalizeToken(req);
    const matched =
      matchedKeywords.some((m) => normalizeToken(m) === norm) ||
      missingWithEvidence.some((m) => normalizeToken(m.keyword) === norm);
    if (matched) requiredHits += 1;
  }

  const requiredRatio = requiredPool.length > 0 ? requiredHits / requiredPool.length : 0.7;
  const totalRatio =
    allCandidates.length > 0
      ? (matchedKeywords.length + missingWithEvidence.length * 0.75) / allCandidates.length
      : 0.7;
  const matchScore = Math.round(Math.min(100, Math.max(0, (requiredRatio * 0.65 + totalRatio * 0.35) * 100)));

  return {
    matchedKeywords: matchedKeywords.slice(0, 30),
    missingWithEvidence: missingWithEvidence.slice(0, 18),
    missingSkills: missingSkills.slice(0, 20),
    matchScore,
  };
}

function scoreTextRelevance(text: string, targetTerms: string[]): number {
  if (targetTerms.length === 0) return 60;
  const corpus = normalizeToken(text);
  let hits = 0;
  for (const term of targetTerms) {
    if (hasKeywordInCorpus(corpus, term)) hits += 1;
  }
  const ratio = hits / Math.min(targetTerms.length, 10);
  return Math.min(100, Math.round(35 + ratio * 65));
}

function buildTargetKeywordPool(input: GenerateContentInput): string[] {
  const pool: string[] = [];
  const rolePreset = RESUME_ROLE_TEMPLATES.find((r) => r.id === input.target.roleTemplateId);
  if (rolePreset) pool.push(...rolePreset.focusKeywords);
  if (input.target.targetJobTitle) {
    pool.push(...input.target.targetJobTitle.split(/[\s/,&-]+/).filter((w) => w.length > 2));
  }
  if (input.jdAnalysis) {
    pool.push(
      ...input.jdAnalysis.matchedKeywords,
      ...input.jdAnalysis.missingWithEvidence.map((m) => m.keyword),
    );
  }
  if (input.addedEvidenceKeywords.length > 0) {
    pool.push(...input.addedEvidenceKeywords);
  }
  return Array.from(new Set(pool.map((s) => s.trim()).filter((s) => s.length > 1)));
}

function findSocialUrl(profile: ProfileData, platformKey: string): string {
  const found = profile.socials.find(
    (s) => s.platform.toLowerCase().includes(platformKey) || s.url.toLowerCase().includes(platformKey),
  );
  return found?.url ?? '';
}

function extractEducationHonors(description: string | undefined): string[] {
  if (!description || !description.trim()) return [];
  const sentences = description
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim().replace(/^[-•*]\s*/, '').replace(/\.$/, ''))
    .filter((s) => s.length >= 10);
  if (sentences.length > 1 && /^completed (postgraduate|undergraduate|senior secondary)/i.test(sentences[0])) {
    return sentences.slice(1, 4);
  }
  return sentences.slice(0, 3);
}

function trimSummaryAtBoundary(raw: string, maxLen = 1150): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const slice = normalized.slice(0, maxLen);
  const lastPeriod = slice.lastIndexOf('.');
  if (lastPeriod > maxLen * 0.55) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  return slice.trim();
}

function isCloudinaryConfigured(): boolean {
  const env = getEnv();
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
}

export const resumeService = {
  async loadPortfolioEvidence(): Promise<PortfolioEvidenceBundle> {
    const [
      { profile },
      { about },
      { items: experiences },
      { items: education },
      { items: projects },
      { categories: skills },
      { items: certifications },
      { items: achievements },
    ] = await Promise.all([
      profileService.getPublicProfile(),
      aboutService.getPublicAbout(),
      credentialsService.getPublicExperience(),
      credentialsService.getPublicEducation(),
      projectsService.getPublicProjectsForHome(),
      skillsService.getPublicSkills(),
      credentialsService.getPublicCertifications(),
      credentialsService.getPublicAchievements(),
    ]);

    return {
      profile,
      about,
      experiences,
      education,
      projects,
      skills,
      certifications,
      achievements,
    };
  },

  /**
   * Analyzes a pasted JD or fetched JD URL with Gemini and compares requirements
   * strictly against Abhishek's verified database portfolio evidence.
   */
  async analyzeJobDescription(input: JdAnalyzeInput): Promise<JdAnalysisResult> {
    let cleanedJdText = input.jdText.trim();
    if (!cleanedJdText && input.jdUrl.trim()) {
      cleanedJdText = await fetchAndCleanJobDescriptionUrl(input.jdUrl.trim());
    }

    if (cleanedJdText.length < 40) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Please paste a job description (at least 40 characters) or provide a valid public JD URL.',
        400,
      );
    }

    const evidence = await this.loadPortfolioEvidence();

    const aiResult = await generate({
      task: 'resume',
      system:
        'You are an expert technical recruiter and ATS parser. Extract structured job requirements accurately from the provided Job Description. Return strictly valid JSON matching the schema. Do not invent requirements not present in the JD.',
      prompt: `Extract job requirements from this Job Description:

Target Title Hint: ${input.targetJobTitle || 'Not specified'}
Company Hint: ${input.company || 'Not specified'}

JOB DESCRIPTION:
"""
${cleanedJdText.slice(0, 14_000)}
"""

Return JSON with keys:
- extractedRole (string)
- extractedCompany (string)
- seniority ("mid" | "senior" | "staff" | "lead" | "principal")
- requiredSkills (string[], max 20 crisp technical/domain skills)
- niceToHaves (string[], max 12)
- keywords (string[], max 25 ATS keywords/tools/methodologies)
- responsibilities (string[], max 8 concise responsibilities)`,
      json: aiJdExtractionSchema,
    });

    const extracted = aiResult.data;
    if (!extracted) {
      throw new AppError(
        ERROR_CODES.AI_ERROR,
        'AI returned an empty JD extraction response. Please retry.',
        502,
      );
    }
    const classified = classifyJdKeywordsAgainstEvidence(extracted, evidence);

    return {
      cleanedJdText,
      extractedRole: extracted.extractedRole || input.targetJobTitle || '',
      extractedCompany: extracted.extractedCompany || input.company || '',
      seniority: extracted.seniority || 'senior',
      requiredSkills: extracted.requiredSkills,
      niceToHaves: extracted.niceToHaves,
      keywords: extracted.keywords,
      responsibilities: extracted.responsibilities,
      matchScore: classified.matchScore,
      matchedKeywords: classified.matchedKeywords,
      missingWithEvidence: classified.missingWithEvidence,
      missingSkills: classified.missingSkills,
    };
  },

  /**
   * Auto-selects and ranks portfolio experience bullets, projects, skills, and certifications
   * by relevance, and optionally rewrites bullets + 3-line summary via Gemini strictly grounded
   * in Abhishek's real database facts and metrics.
   */
  async generateTailoredContent(input: GenerateContentInput): Promise<ResumeSelectedContent> {
    const evidence = await this.loadPortfolioEvidence();
    const countryRule = getCountryRule(input.target.country);
    const targetTerms = buildTargetKeywordPool(input);
    const env = getEnv();

    const isOnePage = input.target.pageLimit === 1;

    // 1. Score and rank experiences & bullets
    const experiences: ResumeExperienceItem[] = evidence.experiences
      .map((exp) => {
        const expRelevance = scoreTextRelevance(
          `${exp.role} ${exp.summary} ${exp.achievements.join(' ')} ${exp.technologies.map((t) => t.name).join(' ')}`,
          targetTerms,
        );
        const bullets: ResumeBulletItem[] = exp.achievements
          .map((ach, idx) => ({
            id: `${exp.id}-b-${idx + 1}`,
            text: ach,
            originalText: ach,
            selected: true,
            relevanceScore: scoreTextRelevance(ach, targetTerms),
          }))
          .sort((a, b) => b.relevanceScore - a.relevanceScore)
          .map((b, idx) => ({
            ...b,
            selected: isOnePage ? idx < 3 : idx < 5,
          }));

        return {
          id: exp.id,
          company: exp.company,
          role: exp.role,
          location: exp.location,
          startDate: exp.start,
          endDate: exp.end,
          selected: true,
          relevanceScore: expRelevance,
          bullets,
        };
      })
      .sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate));

    // 2. Score and rank projects
    const projects: ResumeProjectItem[] = evidence.projects
      .map((proj) => {
        const techNames = proj.techStack.map((t) => t.name);
        const candidateBullets: string[] = [
          ...proj.contributions.map((c) =>
            c.impact ? `${c.title}: ${c.description} (${c.impact})` : `${c.title}: ${c.description}`,
          ),
          ...proj.metrics.map((m) => `Achieved ${m.value} ${m.label} on ${proj.title}.`),
          ...proj.responsibilities,
          ...proj.keyFeatures,
        ]
          .map((s) => s.trim())
          .filter((s) => s.length > 8)
          .slice(0, 6);

        if (candidateBullets.length === 0 && proj.tagline) {
          candidateBullets.push(proj.tagline);
        }

        const bullets: ResumeBulletItem[] = candidateBullets
          .map((text, idx) => ({
            id: `${proj.id}-pb-${idx + 1}`,
            text,
            originalText: text,
            selected: idx < (isOnePage ? 2 : 3),
            relevanceScore: scoreTextRelevance(text, targetTerms),
          }))
          .sort((a, b) => b.relevanceScore - a.relevanceScore);

        const relevanceScore = scoreTextRelevance(
          `${proj.title} ${proj.tagline} ${techNames.join(' ')} ${proj.tags.join(' ')} ${candidateBullets.join(' ')}`,
          targetTerms,
        );

        return {
          id: proj.id,
          title: proj.title,
          tagline: proj.tagline,
          url: proj.projectUrl || proj.repoUrl || '',
          techStack: techNames.slice(0, 14),
          bullets,
          selected: true,
          relevanceScore,
        };
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .map((proj, idx) => ({
        ...proj,
        selected: isOnePage ? idx < 2 : idx < 6,
      }));

    // 3. Score and rank skills
    const skills: ResumeSkillGroup[] = evidence.skills
      .map((cat) => {
        const sortedItems = [...cat.skills]
          .sort(
            (a, b) =>
              scoreTextRelevance(b.name, targetTerms) - scoreTextRelevance(a.name, targetTerms),
          )
          .map((s) => s.name);

        return {
          id: cat.id,
          category: cat.name,
          items: sortedItems,
          selected: true,
          relevanceScore: scoreTextRelevance(`${cat.name} ${sortedItems.join(' ')}`, targetTerms),
        };
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    // 4. Education
    const education: ResumeEducationItem[] = evidence.education.map((edu) => ({
      id: edu.id,
      institution: edu.institution,
      degree: edu.degree,
      field: edu.field,
      startDate: edu.start,
      endDate: edu.end,
      grade: edu.grade || '',
      honors: extractEducationHonors(edu.description),
      selected: !/senior secondary|secondary school|high school|class\s*(x|xii)\b|matric/i.test(
        edu.degree,
      ),
    }));

    // 5. Certifications
    const certifications: ResumeCertificationItem[] = evidence.certifications
      .map((cert) => ({
        id: cert.id,
        title: cert.title,
        issuer: cert.issuer,
        issueDate: cert.issueDate,
        credentialUrl: cert.credentialUrl || '',
        selected: true,
        relevanceScore: scoreTextRelevance(
          `${cert.title} ${cert.issuer} ${cert.skills.join(' ')}`,
          targetTerms,
        ),
      }))
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .map((c, idx) => ({
        ...c,
        selected: isOnePage ? idx < 3 : idx < 12,
      }));

    // 5b. Achievements & Awards
    const achievements: ResumeAchievementItem[] = evidence.achievements
      .map((ach) => ({
        id: ach.id,
        title: ach.title,
        description: ach.description,
        metric: ach.metric ? `${ach.metric.value} ${ach.metric.label}`.trim() : '',
        date: ach.date,
        selected: true,
        relevanceScore: scoreTextRelevance(`${ach.title} ${ach.description}`, targetTerms),
      }))
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .map((a, idx) => ({
        ...a,
        selected: isOnePage ? idx < 3 : idx < 8,
      }));

    // 6. Verified matched keywords ONLY (never add missing skills!)
    const allowedEvidenceKeywords = new Set<string>([
      ...(input.jdAnalysis?.matchedKeywords ?? []),
      ...(input.jdAnalysis?.missingWithEvidence.map((m) => m.keyword) ?? []),
      ...evidence.skills.flatMap((c) => c.skills.map((s) => s.name)),
    ]);

    const verifiedMatchedKeywords = Array.from(
      new Set(
        [
          ...(input.jdAnalysis?.matchedKeywords ?? []),
          ...input.addedEvidenceKeywords.filter((kw) =>
            Array.from(allowedEvidenceKeywords).some(
              (allowed) => normalizeToken(allowed) === normalizeToken(kw),
            ),
          ),
        ].filter(Boolean),
      ),
    ).slice(0, 20);

    // Default summary before optional AI tailoring
    const aboutSummary = evidence.about.summary.replace(/\s+/g, ' ').trim();
    const rawSummary =
      aboutSummary.length >= 220 || /\bexperience\b/i.test(aboutSummary.slice(0, 120))
        ? aboutSummary
        : `${input.target.targetJobTitle} with ${input.target.yearsOfExperience}+ years of experience building production full-stack applications and LLM-powered systems. ${aboutSummary}`;
    let summary = trimSummaryAtBoundary(rawSummary, 1150);

    // 7. Optional AI rewriting of summary (3 lines) and selected bullets
    if (input.rewriteWithAi) {
      const selectedExpPayload = experiences
        .filter((e) => e.selected)
        .map((e) => ({
          experienceId: e.id,
          company: e.company,
          role: e.role,
          bullets: e.bullets
            .filter((b) => b.selected)
            .map((b) => ({ bulletId: b.id, text: b.originalText || b.text })),
        }));

      const selectedProjPayload = projects
        .filter((p) => p.selected)
        .map((p) => ({
          projectId: p.id,
          title: p.title,
          stack: p.techStack,
          bullets: p.bullets
            .filter((b) => b.selected)
            .map((b) => ({ bulletId: b.id, text: b.originalText || b.text })),
        }));

      const aiRes = await generate({
        task: 'resume',
        system: `You are an elite technical resume editor specializing in ATS optimization for senior software & AI engineers.
HARD FACTUAL RULES:
1. NEVER invent skills, technologies, employers, dates, or numerical metrics that are not present in the source bullets or evidence.
2. Rewrite each bullet in the formula: Strong Action Verb + Specific Task/Architecture + Measurable Result (keep exact numbers from source; if a bullet has no number, emphasize concrete technical outcome without fabricating numbers).
3. Write the professional summary as exactly 3 concise lines (~45-65 words), tailored for the target role, using ${countryRule.spelling} English spelling.
4. Keep bullets crisp (under 28 words each), plain text only (no markdown bold/italics).
5. Return strictly valid JSON.`,
        prompt: JSON.stringify({
          candidateName: evidence.profile.fullName,
          targetRole: input.target.targetJobTitle,
          targetCompany: input.target.company || 'General',
          seniority: input.target.seniority,
          yearsOfExperience: input.target.yearsOfExperience,
          country: countryRule.label,
          spelling: countryRule.spelling,
          verifiedKeywordsToMirror: verifiedMatchedKeywords,
          aboutSource: evidence.about.summary,
          experiencesToRewrite: selectedExpPayload,
          projectsToRewrite: selectedProjPayload,
        }),
        json: aiRewriteResponseSchema,
      });

      const rewritten = aiRes.data;
      if (rewritten) {
        if (rewritten.summary.trim()) {
          summary = rewritten.summary.trim();
        }

        const expMap = new Map(rewritten.experienceRewrites.map((r) => [r.experienceId, r.bullets]));
        for (const exp of experiences) {
          const updates = expMap.get(exp.id);
          if (!updates) continue;
          const bulletMap = new Map(updates.map((u) => [u.bulletId, u.text]));
          for (const b of exp.bullets) {
            const nextText = bulletMap.get(b.id);
            if (nextText && nextText.trim()) {
              b.text = nextText.replace(/^[-•*]\s*/, '').trim();
            }
          }
        }

        const projMap = new Map(rewritten.projectRewrites.map((r) => [r.projectId, r.bullets]));
        for (const proj of projects) {
          const updates = projMap.get(proj.id);
          if (!updates) continue;
          const bulletMap = new Map(updates.map((u) => [u.bulletId, u.text]));
          for (const b of proj.bullets) {
            const nextText = bulletMap.get(b.id);
            if (nextText && nextText.trim()) {
              b.text = nextText.replace(/^[-•*]\s*/, '').trim();
            }
          }
        }
      }
    }

    const generalHeadline =
      evidence.profile.roles.length >= 2
        ? evidence.profile.roles.join(' | ')
        : evidence.profile.headline || input.target.targetJobTitle;

    return {
      header: {
        fullName: evidence.profile.fullName,
        headline:
          input.target.mode === 'general'
            ? generalHeadline
            : input.target.targetJobTitle || evidence.profile.headline,
        email: env.ADMIN_EMAIL || 'abhishekgargdev959@gmail.com',
        phone: '+91-8708292063',
        location: evidence.about.location || 'Pune, Maharashtra, India (Open to Relocation)',
        linkedinUrl: findSocialUrl(evidence.profile, 'linkedin'),
        githubUrl: findSocialUrl(evidence.profile, 'github'),
        portfolioUrl:
          findSocialUrl(evidence.profile, 'website') || getPublicSiteUrl(),
        nationality: '',
        visaStatus: '',
        includeRefereesLine: input.target.country === 'au_nz',
        includePhoto: false,
        photoUrl: '',
      },
      summary,
      experiences,
      projects,
      skills,
      education,
      certifications,
      achievements,
      matchedKeywords: verifiedMatchedKeywords,
    };
  },

  /**
   * Renders the resume server-side (PDF / DOCX / TXT), runs real PDF text extraction
   * ATS checks, optionally uploads the PDF to Cloudinary as `raw` and saves a ResumeVersion.
   */
  async renderResume(input: RenderResumeInput): Promise<{
    buffer: Buffer;
    filename: string;
    mimeType: string;
    atsReport: AtsCheckReport;
    version: ResumeVersionRecord | null;
    cloudinaryUploaded: boolean;
  }> {
    const pdfBuffer = await renderResumePdfBuffer(
      input.selectedContent,
      input.style,
      input.target.country,
    );

    const jdKeywords = [
      ...(input.jdAnalysis?.requiredSkills ?? []),
      ...(input.jdAnalysis?.keywords ?? []),
    ];

    const atsReport = runAtsCheck({
      pdfBuffer,
      content: input.selectedContent,
      style: input.style,
      country: input.target.country,
      jdKeywords,
      pageLimit: input.target.pageLimit,
    });

    const filename = buildResumeFilename(
      input.target.targetJobTitle,
      input.target.company,
      input.format,
    );

    let outputBuffer = pdfBuffer;
    let mimeType = 'application/pdf';

    if (input.format === 'docx') {
      outputBuffer = await renderResumeDocxBuffer(
        input.selectedContent,
        input.style,
        input.target.country,
      );
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else if (input.format === 'txt') {
      const txt = renderResumePlainText(
        input.selectedContent,
        input.style,
        input.target.country,
      );
      outputBuffer = Buffer.from(txt, 'utf-8');
      mimeType = 'text/plain; charset=utf-8';
    }

    let version: ResumeVersionRecord | null = null;
    let cloudinaryUploaded = false;

    if (input.saveVersion) {
      let pdfUrl = '';
      let pdfPublicId = '';

      if (isCloudinaryConfigured()) {
        try {
          const uploaded = await uploadAsset(pdfBuffer, 'application/pdf', 'resumes');
          pdfUrl = uploaded.url;
          pdfPublicId = uploaded.publicId;
          cloudinaryUploaded = true;
        } catch (err) {
          logger.warn('Cloudinary raw upload failed for resume PDF; saving local stream URL fallback', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const defaultTitle =
        input.title.trim() ||
        `${input.target.targetJobTitle}${input.target.company ? ` — ${input.target.company}` : ''} (${getCountryRule(input.target.country).label})`;

      version = await resumeRepository.create({
        title: defaultTitle,
        targetRole: input.target.targetJobTitle,
        company: input.target.company || '',
        country: input.target.country,
        mode: input.target.mode,
        jdText: input.jdAnalysis?.cleanedJdText || input.target.jdText || '',
        jdUrl: input.target.jdUrl || '',
        jdAnalysis: input.jdAnalysis ?? null,
        selectedContent: input.selectedContent,
        style: input.style,
        templateKey: input.style.templateKey,
        pdfUrl,
        pdfPublicId,
        filename: buildResumeFilename(input.target.targetJobTitle, input.target.company, 'pdf'),
        matchScore: input.jdAnalysis?.matchScore ?? atsReport.score,
        atsReport,
      });

      // If Cloudinary was not configured, attach the self-hosted stream URL so Download works immediately
      if (!pdfUrl && version) {
        const fallbackUrl = API_ROUTES.PUBLIC_RESUME_VERSION(version.id);
        version = (await resumeRepository.updateFields(version.id, { pdfUrl: fallbackUrl })) ?? version;
      }
    }

    return {
      buffer: outputBuffer,
      filename,
      mimeType,
      atsReport,
      version,
      cloudinaryUploaded,
    };
  },

  async listVersions(searchQuery?: string): Promise<ResumeVersionRecord[]> {
    return resumeRepository.list(searchQuery);
  },

  async getDefaultVersion(): Promise<ResumeVersionRecord | null> {
    const versions = await resumeRepository.list();
    return versions.find((v) => v.isDefault) ?? versions[0] ?? null;
  },

  async getVersion(id: string): Promise<ResumeVersionRecord> {
    const found = await resumeRepository.findById(id);
    if (!found) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Resume version not found.', 404);
    }
    return found;
  },

  async renderVersionPdfBuffer(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const version = await this.getVersion(id);
    const buffer = await renderResumePdfBuffer(
      version.selectedContent,
      version.style,
      version.country,
    );
    const filename =
      version.filename || buildResumeFilename(version.targetRole, version.company, 'pdf');
    return { buffer, filename };
  },

  /**
   * Resolves the active public resume document data (content, style, country, filename)
   * without running server-side PDF rendering, so the browser can build the PDF via
   * client-side `@react-pdf/renderer`.
   */
  async getPublicResumeDocumentData(): Promise<PublicResumeDocumentPayload> {
    const { profile } = await profileService.getPublicProfile();
    if (!profile.resume.enabled) {
      throw AppError.notFound('Resume download is currently disabled.');
    }

    const versions = isDatabaseConfigured()
      ? await resumeRepository.list().catch(() => [] as ResumeVersionRecord[])
      : [];
    const explicitDefault = versions.find((v) => v.isDefault) ?? null;

    if (explicitDefault) {
      const targetRole =
        explicitDefault.targetRole || profile.roles[0] || profile.headline || 'Resume';
      const company = explicitDefault.company || '';
      return {
        content: explicitDefault.selectedContent,
        style: explicitDefault.style,
        country: explicitDefault.country,
        filename: buildResumeFilename(targetRole, company, 'pdf'),
      };
    }

    const targetRole =
      profile.roles[0] || profile.headline || 'Senior AI & Full Stack Engineer';
    const country: ResumeCountryCode = 'india';
    const content = await this.generateTailoredContent({
      target: {
        mode: 'general',
        targetJobTitle: targetRole,
        company: '',
        country,
        seniority: 'senior',
        yearsOfExperience: 4,
        pageLimit: 2,
        roleTemplateId: 'senior-ai-fullstack',
        euStyle: 'standard',
        jdText: '',
        jdUrl: '',
      },
      jdAnalysis: null,
      addedEvidenceKeywords: [],
      rewriteWithAi: false,
    });

    return {
      content,
      style: defaultPublicStyleConfig(),
      country,
      filename: buildResumeFilename(targetRole, '', 'pdf'),
    };
  },

  /**
   * Generates the public resume file on-the-fly using our server-side exporters
   * (@react-pdf/renderer for PDF, `docx` for DOCX, or plain text for TXT),
   * drawing from an explicit `isDefault` saved version if one exists or live portfolio data.
   */
  async generatePublicResumeDownload(opts: {
    format?: ResumeExportFormat;
    userAgent: string | null;
    referrer: string | null;
    source?: string;
  }): Promise<{ buffer: Buffer; filename: string; mimeType: string; tracked: boolean }> {
    const docData = await this.getPublicResumeDocumentData();
    const format: ResumeExportFormat =
      opts.format === 'docx' || opts.format === 'txt' ? opts.format : 'pdf';

    let buffer: Buffer;
    let mimeType: string;
    if (format === 'docx') {
      buffer = await renderResumeDocxBuffer(docData.content, docData.style, docData.country);
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else if (format === 'txt') {
      const txt = renderResumePlainText(docData.content, docData.style, docData.country);
      buffer = Buffer.from(txt, 'utf-8');
      mimeType = 'text/plain; charset=utf-8';
    } else {
      buffer = await renderResumePdfBuffer(docData.content, docData.style, docData.country);
      mimeType = 'application/pdf';
    }

    const baseRole = docData.content.header.headline || 'Resume';
    const filename = buildResumeFilename(baseRole, '', format);

    let tracked = false;
    if (!isBotUserAgent(opts.userAgent) && isDatabaseConfigured()) {
      try {
        await profileRepository.recordResumeDownload({
          referrerHost: extractReferrerHost(opts.referrer ?? undefined),
          source: opts.source ?? 'hero',
        });
        tracked = true;
      } catch (err) {
        logger.warn('Failed to record resume download analytics event', { error: err });
      }
    }

    return { buffer, filename, mimeType, tracked };
  },

  async duplicateVersion(id: string, customTitle?: string): Promise<ResumeVersionRecord> {
    const source = await this.getVersion(id);
    const title = customTitle?.trim() || `${source.title} (Copy)`;
    return resumeRepository.create({
      title,
      targetRole: source.targetRole,
      company: source.company,
      country: source.country,
      mode: source.mode,
      jdText: source.jdText,
      jdUrl: source.jdUrl,
      jdAnalysis: source.jdAnalysis,
      selectedContent: structuredClone(source.selectedContent),
      style: structuredClone(source.style),
      templateKey: source.templateKey,
      pdfUrl: source.pdfUrl,
      pdfPublicId: '',
      filename: source.filename,
      matchScore: source.matchScore,
      atsReport: source.atsReport,
      coverLetter: source.coverLetter,
      isDefault: false,
    });
  },

  async deleteVersion(id: string): Promise<void> {
    const removed = await resumeRepository.delete(id);
    if (!removed) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Resume version not found.', 404);
    }
    if (removed.pdfPublicId && isCloudinaryConfigured()) {
      await deleteAsset(removed.pdfPublicId, 'raw').catch((err) =>
        logger.warn('Failed to delete resume PDF from Cloudinary', { error: err }),
      );
    }
  },

  /**
   * Marks a ResumeVersion as the public default resume and updates ProfileModel.resume
   * so the home page "Download Resume" button serves this version immediately.
   */
  async setDefaultVersion(versionId: string, actorEmail: string): Promise<ResumeVersionRecord> {
    const updated = await resumeRepository.setDefault(versionId);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Resume version not found.', 404);
    }

    const publicUrl = updated.pdfUrl || API_ROUTES.PUBLIC_RESUME_VERSION(updated.id);

    if (isDatabaseConfigured()) {
      await profileRepository.update({
        resume: {
          url: publicUrl,
          publicId: updated.pdfPublicId || '',
          enabled: true,
        },
      });
    } else {
      const globalMemory = globalThis as unknown as {
        __agProfileWorkspace?: { workspace: { resumeUrl: string; resumeEnabled: boolean } };
      };
      if (globalMemory.__agProfileWorkspace) {
        globalMemory.__agProfileWorkspace.workspace.resumeUrl = publicUrl;
        globalMemory.__agProfileWorkspace.workspace.resumeEnabled = true;
      }
    }

    await invalidateSectionPublicCaches('profile');
    await auditLogRepository
      .record({
        action: 'profile.update',
        outcome: 'success',
        actorEmail,
        ipHash: 'admin-session',
        userAgent: 'admin-resume',
        reason: `Set "${updated.title}" as public default resume (${publicUrl})`,
      })
      .catch(() => undefined);

    return updated;
  },

  /**
   * Generates a tailored ~250-word cover letter tied to a saved ResumeVersion,
   * drawing on the JD and Abhishek's top 3 most relevant verified achievements.
   */
  async generateCoverLetter(input: CoverLetterInput): Promise<{
    version: ResumeVersionRecord;
    coverLetter: string;
    wordCount: number;
    usedAchievements: string[];
  }> {
    const [version, evidence] = await Promise.all([
      this.getVersion(input.versionId),
      this.loadPortfolioEvidence(),
    ]);

    const countryRule = getCountryRule(version.country);
    const jdKeywords = [
      ...(version.jdAnalysis?.requiredSkills ?? []),
      ...(version.jdAnalysis?.keywords ?? []),
      ...version.selectedContent.matchedKeywords,
    ];

    const achievementCandidates: Array<{ text: string; score: number }> = [
      ...evidence.achievements.map((a) => ({
        text: `${a.title}: ${a.description}${a.metric ? ` (${a.metric.value} ${a.metric.label})` : ''}`,
        score: scoreTextRelevance(`${a.title} ${a.description}`, jdKeywords),
      })),
      ...version.selectedContent.experiences
        .filter((e) => e.selected)
        .flatMap((e) =>
          e.bullets
            .filter((b) => b.selected)
            .map((b) => ({
              text: `${e.role} at ${e.company} — ${b.text}`,
              score: scoreTextRelevance(b.text, jdKeywords),
            })),
        ),
    ];

    const top3Achievements = achievementCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((a) => a.text);

    const aiRes = await generate({
      task: 'resume',
      system: `You are writing a high-signal, authentic cover letter for ${version.selectedContent.header.fullName}.
HARD RULES:
- Length: ~230 to 260 words (target 250 words).
- Use ${countryRule.spelling} English spelling.
- Tone: ${input.tone}, direct, senior engineer voice (zero fluff, zero clichés like "I am writing to express my interest").
- Ground every claim in the provided 3 achievements and resume summary. NEVER invent metrics or skills.
- Format as clean plain text paragraphs with greeting and sign-off.`,
      prompt: `Target Role: ${version.targetRole}
Target Company: ${version.company || 'the engineering team'}
Country / Market: ${countryRule.label}
Candidate Summary: ${version.selectedContent.summary}

Top 3 Relevant Achievements (weave naturally into the letter):
${top3Achievements.map((a, i) => `${i + 1}. ${a}`).join('\n')}

Job Description Context:
${(version.jdText || 'General application for a senior AI / Full Stack engineering role.').slice(0, 4000)}

${input.customNotes ? `Additional Notes from Candidate: ${input.customNotes}` : ''}`,
    });

    const coverLetter = (aiRes.text ?? '').trim();
    const wordCount = coverLetter.split(/\s+/).filter(Boolean).length;

    const updated =
      (await resumeRepository.updateFields(version.id, { coverLetter })) ?? {
        ...version,
        coverLetter,
      };

    return {
      version: updated,
      coverLetter,
      wordCount,
      usedAchievements: top3Achievements,
    };
  },
};
