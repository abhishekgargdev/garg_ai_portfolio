import crypto from 'node:crypto';
import { z } from 'zod';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import {
  EXPLAIN_STYLE_META,
  LEARNING_DIFFICULTIES,
  LEARNING_DOMAINS,
  LEARNING_TOPIC_CATEGORIES,
  SYSTEM_DESIGN_TRACK,
  type ExplainStyle,
  type LearningDomain,
} from '@/constants/learning';
import { ADMIN_ROUTES } from '@/constants/routes';
import { generate } from '@/lib/ai';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { renderEmailBundle } from '@/lib/emails/render';
import { AppError } from '@/lib/errors';
import {
  buildLearningHeatmap,
  computeLearningStreaks,
  computeNextSpacedReview,
  getIstDateKey,
  normalizeTopicTitle,
  sanitizeExternalResourceUrl,
} from '@/lib/learning/spaced-repetition';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { ExperienceItemModel, type ExperienceItemDocument } from '@/models/experience.model';
import { ProjectModel, type ProjectDocument } from '@/models/project.model';
import { SkillCategoryModel, type SkillCategoryDocument } from '@/models/skill-category.model';
import { learningRepository } from '@/repositories/learning.repository';
import { targetRepository } from '@/repositories/target.repository';
import type {
  AddDraftSkillInput,
  DailyTopicMix,
  DomainRating,
  GenerateDailyTopicsInput,
  GradeQuestionInput,
  LearningFollowUpMessage,
  LearningLesson,
  LearningProfileRecord,
  LearningProgressSummary,
  LearningQuestion,
  LearningResource,
  LearningTopicRecord,
  LearningWorkspacePayload,
  SendDigestInput,
  SystemDesignAttemptRecord,
  SystemDesignReview,
  SystemDesignSubmitInput,
  TopicFollowUpInput,
  UpdateLearningSettingsInput,
  UpdateLearningTopicInput,
} from '@/types/learning';

interface PortfolioLearningContext {
  skills: Array<{ category: string; items: string[] }>;
  projects: Array<{ title: string; tagline: string; techStack: string[] }>;
  experiences: Array<{ company: string; role: string; summary: string; tech: string[] }>;
  targets: Array<{ company: string; roles: string[]; techStack: string[] }>;
}

const aiSkillGapSchema = z.object({
  domains: z.array(
    z.object({
      domain: z.enum(LEARNING_DOMAINS),
      aiEstimatedDepth: z.number().min(0).max(100),
      notes: z.string().max(260),
    }),
  ),
  strengths: z.array(z.string()).min(2).max(8),
  weakAreas: z.array(z.string()).min(2).max(8),
  emergingTech: z.array(z.string()).min(2).max(8),
  architectureGaps: z.array(z.string()).min(2).max(8),
});

const aiDailyTopicsSchema = z.object({
  topics: z.array(
    z.object({
      title: z.string().min(4).max(160),
      category: z.enum(LEARNING_TOPIC_CATEGORIES),
      difficulty: z.enum(LEARNING_DIFFICULTIES),
      domain: z.enum(LEARNING_DOMAINS),
      why: z.string().min(10).max(500),
      estimatedMinutes: z.number().int().min(10).max(90),
    }),
  ),
});

const aiLessonBundleSchema = z.object({
  lesson: z.object({
    conceptSimple: z.string().min(20),
    whyItMatters: z.string().min(20),
    howItWorks: z.string().min(30),
    mermaidDiagram: z.string().default(''),
    codeExample: z.object({
      language: z.string().default('typescript'),
      title: z.string().default('Production Example'),
      code: z.string().min(10),
      explanation: z.string().min(10),
    }),
    realWorldAtScale: z.string().min(20),
    commonMistakes: z.array(z.string()).min(2).max(6),
    applyInMyProject: z.object({
      projectName: z.string().min(2),
      suggestion: z.string().min(20),
    }),
    interviewAngle: z.string().min(20),
  }),
  questions: z
    .array(
      z.object({
        type: z.enum(['mcq', 'short_answer', 'scenario']),
        prompt: z.string().min(8),
        options: z.array(z.string()).default([]),
        correctOptionIndex: z.number().int().min(0).max(5).nullable().optional().default(null),
        modelAnswer: z.string().min(5),
      }),
    )
    .min(6)
    .max(10),
  resources: z
    .array(
      z.object({
        title: z.string().min(3).max(160),
        sourceName: z.string().min(2).max(100),
        url: z.string().max(400).default(''),
        resourceType: z.enum(['docs', 'paper', 'guide', 'spec', 'book']).default('docs'),
        note: z.string().max(220).default(''),
      }),
    )
    .min(2)
    .max(6),
});

const aiGradeAnswerSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().min(10).max(1200),
  modelAnswer: z.string().min(10).max(1500),
});

const aiSystemDesignReviewSchema = z.object({
  overallScore: z.number().min(0).max(100),
  summary: z.string().min(20).max(1000),
  strengths: z.array(z.string()).min(1).max(6),
  gaps: z.array(z.string()).min(1).max(6),
  staffLevelUpgrades: z.array(z.string()).min(1).max(6),
  stepFeedback: z.array(
    z.object({
      stepKey: z.enum(['requirements', 'estimates', 'api', 'dataModel', 'architecture', 'tradeoffs']),
      score: z.number().min(0).max(100),
      feedback: z.string().min(10).max(600),
    }),
  ),
});

async function loadPortfolioContext(): Promise<PortfolioLearningContext> {
  const targets = await targetRepository.listTargets().catch(() => []);
  const targetList = targets.slice(0, 12).map((t) => ({
    company: t.company,
    roles: t.rolesOfInterest,
    techStack: t.techStack,
  }));

  if (!isDatabaseConfigured()) {
    return {
      skills: [
        { category: 'Full Stack', items: ['Next.js', 'TypeScript', 'React', 'Node.js', 'Tailwind CSS'] },
        { category: 'Data & AI', items: ['MongoDB', 'Mongoose', 'Upstash Redis', 'LLM Integrations', 'RAG'] },
      ],
      projects: [
        {
          title: 'Personal Portfolio & Admin CMS',
          tagline: 'Next.js App Router portfolio with AI routing, ATS resume studio, and mailbox automation',
          techStack: ['Next.js', 'TypeScript', 'MongoDB', 'Upstash Redis', 'Gemini API'],
        },
      ],
      experiences: [
        {
          company: 'Senior Full Stack & AI Engineering',
          role: 'Senior AI / Full Stack Engineer',
          summary: 'Building MERN, Next.js, TypeScript, Node.js, and production LLM applications.',
          tech: ['Next.js', 'TypeScript', 'Node.js', 'MongoDB', 'LLM'],
        },
      ],
      targets: targetList,
    };
  }

  await connectDB();
  const [skillDocs, projectDocs, expDocs] = await Promise.all([
    SkillCategoryModel.find({}).sort({ order: 1 }).lean<SkillCategoryDocument[]>(),
    ProjectModel.find({}).sort({ order: 1 }).limit(12).lean<ProjectDocument[]>(),
    ExperienceItemModel.find({}).sort({ start: -1 }).limit(8).lean<ExperienceItemDocument[]>(),
  ]);

  return {
    skills: skillDocs.map((c: SkillCategoryDocument) => ({
      category: c.name,
      items: (c.skills ?? []).map((s: { name: string }) => s.name),
    })),
    projects: projectDocs.map((p: ProjectDocument) => ({
      title: p.title,
      tagline: p.tagline || '',
      techStack: (p.techStack ?? []).map((t: { name: string }) => t.name),
    })),
    experiences: expDocs.map((e: ExperienceItemDocument) => ({
      company: e.company,
      role: e.role,
      summary: e.summary || '',
      tech: (e.technologies ?? []).map((t: { name: string }) => t.name),
    })),
    targets: targetList,
  };
}

function computeProgress(
  allTopics: LearningTopicRecord[],
  weeklyGoal: number,
  todayKey: string,
): LearningProgressSummary {
  const completedTopics = allTopics.filter((t) => t.completedAt !== null);
  const completedDateKeys = completedTopics.map((t) =>
    getIstDateKey(new Date(t.completedAt as string)),
  );
  const { currentStreak, longestStreak } = computeLearningStreaks(completedDateKeys, todayKey);
  const heatmap = buildLearningHeatmap(completedDateKeys, 84, todayKey);

  const sevenDaysAgoMs = Date.parse(`${todayKey}T00:00:00Z`) - 6 * 86_400_000;
  const completedThisWeek = completedTopics.filter(
    (t) => Date.parse(`${getIstDateKey(new Date(t.completedAt as string))}T00:00:00Z`) >= sevenDaysAgoMs,
  ).length;

  const nowMs = Date.now();
  const dueForReviewCount = allTopics.filter(
    (t) =>
      (t.status === 'done' || t.status === 'revisit') &&
      t.nextReviewAt !== null &&
      Date.parse(t.nextReviewAt) <= nowMs,
  ).length;

  const scoredTopics = allTopics.filter((t) => typeof t.quizScore === 'number');
  const averageQuizScore =
    scoredTopics.length > 0
      ? Math.round(
          scoredTopics.reduce((sum, t) => sum + (t.quizScore ?? 0), 0) / scoredTopics.length,
        )
      : null;

  const weakTopics = allTopics
    .filter(
      (t) =>
        t.status === 'revisit' ||
        (typeof t.quizScore === 'number' && t.quizScore < 75),
    )
    .sort((a, b) => (a.quizScore ?? 50) - (b.quizScore ?? 50))
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      title: t.title,
      domain: t.domain,
      quizScore: t.quizScore,
      status: t.status,
    }));

  return {
    streakDays: currentStreak,
    longestStreakDays: longestStreak,
    weeklyGoal,
    completedThisWeek,
    totalCompleted: allTopics.filter((t) => t.status === 'done').length,
    totalTopics: allTopics.length,
    dueForReviewCount,
    averageQuizScore,
    weakTopics,
    heatmap,
  };
}

export const learningService = {
  async getWorkspaceState(): Promise<LearningWorkspacePayload> {
    const todayDateKey = getIstDateKey();
    const [profile, allTopics, dueReviewTopics, systemDesignAttempts] = await Promise.all([
      learningRepository.getOrCreateProfile(),
      learningRepository.listTopics(250),
      learningRepository.findDueReviewTopics(),
      learningRepository.listSystemDesignAttempts(),
    ]);

    const todayTopics = allTopics.filter((t) => t.scheduledDate === todayDateKey);
    const progress = computeProgress(allTopics, profile.weeklyGoal, todayDateKey);

    return {
      profile,
      todayDateKey,
      todayTopics,
      dueReviewTopics,
      allTopics,
      systemDesignAttempts,
      progress,
    };
  },

  /**
   * Reads Skills, Projects, Experience, and Target Companies from DB and asks Gemini
   * to estimate domain depth across all 9 engineering domains + strengths/gaps.
   */
  async runSkillGapAnalysis(): Promise<LearningProfileRecord> {
    const [existingProfile, ctx] = await Promise.all([
      learningRepository.getOrCreateProfile(),
      loadPortfolioContext(),
    ]);

    const selfRatingMap = new Map<LearningDomain, number>(
      existingProfile.domains.map((d) => [d.domain, d.selfRating]),
    );

    const aiRes = await generate({
      task: 'learning',
      system: `You are a Staff Engineer and career mentor analyzing Abhishek Garg's real engineering portfolio and target companies.
Evaluate depth objectively across ALL 9 domains: ${LEARNING_DOMAINS.join(', ')}.
Return strictly valid JSON with realistic scores (0-100), concrete strengths, shallow/weak areas, emerging technologies worth learning now, and system design/architecture gaps grounded strictly in the provided data.`,
      prompt: JSON.stringify({
        candidate: 'Abhishek Garg — Senior AI / Full Stack Engineer',
        skills: ctx.skills,
        projects: ctx.projects,
        experiences: ctx.experiences,
        targetCompanies: ctx.targets,
      }),
      json: aiSkillGapSchema,
    });

    if (!aiRes.data) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI returned an empty skill gap analysis.', 502);
    }

    const aiDomainMap = new Map(aiRes.data.domains.map((d) => [d.domain, d]));
    const mergedDomains: DomainRating[] = LEARNING_DOMAINS.map((domain) => {
      const aiEntry = aiDomainMap.get(domain);
      const aiDepth = Math.round(aiEntry?.aiEstimatedDepth ?? 68);
      return {
        domain,
        selfRating: selfRatingMap.get(domain) ?? aiDepth,
        aiEstimatedDepth: aiDepth,
        notes: aiEntry?.notes ?? '',
      };
    });

    return learningRepository.updateProfile({
      domains: mergedDomains,
      strengths: aiRes.data.strengths,
      weakAreas: aiRes.data.weakAreas,
      emergingTech: aiRes.data.emergingTech,
      architectureGaps: aiRes.data.architectureGaps,
      lastAnalyzedAt: new Date(),
    });
  },

  async updateSettings(input: UpdateLearningSettingsInput): Promise<LearningProfileRecord> {
    return learningRepository.updateProfile({
      ...(input.domains ? { domains: input.domains } : {}),
      ...(input.dailyMix ? { dailyMix: input.dailyMix } : {}),
      ...(input.weeklyGoal !== undefined ? { weeklyGoal: input.weeklyGoal } : {}),
      ...(input.weeklyDigestEnabled !== undefined
        ? { weeklyDigestEnabled: input.weeklyDigestEnabled }
        : {}),
      ...(input.digestEmail !== undefined ? { digestEmail: input.digestEmail } : {}),
    });
  },

  /**
   * Generates today's daily topics (default 5) using the configured mix, strictly avoiding
   * previously completed/scheduled topics, and surfacing spaced-repetition revisits due today.
   */
  async generateDailyTopics(input: GenerateDailyTopicsInput = { force: false }): Promise<{
    dateKey: string;
    created: LearningTopicRecord[];
    todayTopics: LearningTopicRecord[];
    dueReviewTopics: LearningTopicRecord[];
    reusedExisting: boolean;
  }> {
    const dateKey = getIstDateKey();
    const [profile, allTopics, dueReviewTopics, ctx] = await Promise.all([
      learningRepository.getOrCreateProfile(),
      learningRepository.listTopics(300),
      learningRepository.findDueReviewTopics(),
      loadPortfolioContext(),
    ]);

    // Mark any due 'done' topics as 'revisit' so they surface prominently
    for (const due of dueReviewTopics) {
      if (due.status === 'done') {
        await learningRepository.updateTopic(due.id, { status: 'revisit' });
      }
    }

    const existingToday = allTopics.filter((t) => t.scheduledDate === dateKey);
    if (!input.force && existingToday.length > 0) {
      return {
        dateKey,
        created: [],
        todayTopics: existingToday,
        dueReviewTopics,
        reusedExisting: true,
      };
    }

    const mix: DailyTopicMix = input.mix ?? profile.dailyMix;
    const totalRequested =
      mix.currentStack + mix.systemDesign + mix.emergingTech + mix.targetCompany;

    const existingTitles = allTopics.map((t) => t.title);
    const existingNormalized = new Set(allTopics.map((t) => t.normalizedTitle));

    const aiRes = await generate({
      task: 'learning',
      system: `You are Abhishek Garg's Senior/Staff Engineering Personal Learning Coach.
Generate EXACTLY ${totalRequested} high-leverage, non-trivial engineering learning topics for today (${dateKey}).
REQUIRED CATEGORY MIX:
- current_stack: ${mix.currentStack} topic(s) deepening his existing stack (Next.js, React, TypeScript, Node.js, MongoDB, Redis, LLM/RAG)
- system_design: ${mix.systemDesign} topic(s) on distributed systems / architecture
- emerging_tech: ${mix.emergingTech} topic(s) on high-signal emerging tech (AI agents, MCP, evals, modern runtime internals)
- target_company: ${mix.targetCompany} topic(s) tied specifically to one of his Target Companies' tech stacks

RULES:
1. NEVER repeat or closely paraphrase any topic in "alreadyCoveredTopics".
2. In "why", explicitly connect the topic to one of his specific skills, projects, weak areas, or target companies.
3. Keep estimatedMinutes realistic (15-45 min).
4. Return strictly valid JSON matching the schema.`,
      prompt: JSON.stringify({
        mix,
        weakAreas: profile.weakAreas,
        architectureGaps: profile.architectureGaps,
        skills: ctx.skills,
        projects: ctx.projects.map((p) => ({ title: p.title, techStack: p.techStack })),
        targetCompanies: ctx.targets,
        alreadyCoveredTopics: existingTitles.slice(0, 120),
      }),
      json: aiDailyTopicsSchema,
    });

    if (!aiRes.data) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI returned an empty daily topics response.', 502);
    }

    const uniqueNew = aiRes.data.topics
      .filter((t) => {
        const norm = normalizeTopicTitle(t.title);
        if (!norm || existingNormalized.has(norm)) return false;
        existingNormalized.add(norm);
        return true;
      })
      .slice(0, totalRequested);

    const created = await learningRepository.createTopics(
      uniqueNew.map((t) => ({
        title: t.title.trim(),
        normalizedTitle: normalizeTopicTitle(t.title),
        category: t.category,
        difficulty: t.difficulty,
        domain: t.domain,
        why: t.why.trim(),
        estimatedMinutes: t.estimatedMinutes,
        status: 'new',
        scheduledDate: dateKey,
        reviewStage: 0,
        lesson: null,
        explainVariants: {},
        questions: [],
        resources: [],
        followUpChat: [],
        notes: '',
        quizScore: null,
      })),
    );

    const updatedAll = [...created, ...allTopics];
    const todayTopics = updatedAll.filter((t) => t.scheduledDate === dateKey);
    const progress = computeProgress(updatedAll, profile.weeklyGoal, dateKey);
    await learningRepository.syncDailyLearningLog(todayTopics, progress.streakDays, dateKey);

    return {
      dateKey,
      created,
      todayTopics,
      dueReviewTopics,
      reusedExisting: false,
    };
  },

  async getTopic(id: string): Promise<LearningTopicRecord> {
    const topic = await learningRepository.findTopicById(id);
    if (!topic) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }
    return topic;
  },

  async updateTopic(id: string, input: UpdateLearningTopicInput): Promise<LearningTopicRecord> {
    const existing = await this.getTopic(id);
    const patch: Parameters<typeof learningRepository.updateTopic>[1] = {};

    if (input.notes !== undefined) {
      patch.notes = input.notes;
    }

    if (input.status !== undefined) {
      patch.status = input.status;
      if (input.status === 'done') {
        const now = new Date();
        const { nextReviewStage, nextReviewAt } = computeNextSpacedReview(
          existing.reviewStage,
          now,
        );
        patch.completedAt = now;
        patch.reviewStage = nextReviewStage;
        patch.nextReviewAt = nextReviewAt;
      }
    }

    const updated = await learningRepository.updateTopic(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }

    // Keep main dashboard LearningLog widget updated
    const dateKey = getIstDateKey();
    const [profile, allTopics] = await Promise.all([
      learningRepository.getOrCreateProfile(),
      learningRepository.listTopics(250),
    ]);
    const todayTopics = allTopics.filter((t) => t.scheduledDate === dateKey);
    const progress = computeProgress(allTopics, profile.weeklyGoal, dateKey);
    await learningRepository.syncDailyLearningLog(todayTopics, progress.streakDays, dateKey);

    return updated;
  },

  async deleteTopic(id: string): Promise<void> {
    const deleted = await learningRepository.deleteTopic(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }
  },

  /**
   * Generates a complete structured lesson (with Mermaid diagram, code example,
   * specific project application, interview angle), 8 practice questions (3 MCQ,
   * 3 short answer, 2 scenario), and official-doc resources flagged with verifyLink: true.
   */
  async generateLessonForTopic(id: string, force = false): Promise<LearningTopicRecord> {
    const topic = await this.getTopic(id);
    if (!force && topic.lesson && topic.questions.length >= 6) {
      return topic;
    }

    const ctx = await loadPortfolioContext();

    const aiRes = await generate({
      task: 'learning',
      system: `You are a Principal Engineer teaching Abhishek Garg (Senior AI / Full Stack Engineer).
Produce a deeply practical, crystal-clear lesson + 8 practice questions + curated official documentation references.
REQUIREMENTS:
1. lesson.mermaidDiagram: Provide clean, valid Mermaid flowchart or sequenceDiagram syntax (e.g., "flowchart LR\\n  A[Client] --> B[API Gateway]") illustrating how it works. Do NOT wrap in triple backticks.
2. lesson.applyInMyProject: Pick ONE concrete project from Abhishek's real project list and give a specific, actionable way to apply this concept there.
3. questions: Generate EXACTLY 8 questions:
   - 3 items with type="mcq" (exactly 4 options, valid 0-based correctOptionIndex, concise modelAnswer explaining why)
   - 3 items with type="short_answer" (options=[], correctOptionIndex=null, thorough modelAnswer)
   - 2 items with type="scenario" (real production or system design scenario, options=[], correctOptionIndex=null, detailed Staff-level modelAnswer)
4. resources: Prefer official documentation, RFCs, or canonical engineering blogs BY NAME (e.g. "Next.js Official Docs — Caching", "PostgreSQL Documentation — MVCC"). Only include canonical top-level doc URLs you are confident exist, or leave url="" if unsure.
5. Return strictly valid JSON.`,
      prompt: JSON.stringify({
        topic: {
          title: topic.title,
          category: topic.category,
          domain: topic.domain,
          difficulty: topic.difficulty,
          why: topic.why,
        },
        abhishekProjects: ctx.projects,
        abhishekSkills: ctx.skills,
      }),
      json: aiLessonBundleSchema,
    });

    if (!aiRes.data) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI returned an empty lesson payload.', 502);
    }

    const cleanedMermaid = aiRes.data.lesson.mermaidDiagram
      .replace(/^```(?:mermaid)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const lesson: LearningLesson = {
      ...aiRes.data.lesson,
      mermaidDiagram: cleanedMermaid,
    };

    const questions: LearningQuestion[] = aiRes.data.questions.map((q, idx) => ({
      id: `q-${idx + 1}-${crypto.randomUUID().slice(0, 6)}`,
      type: q.type,
      prompt: q.prompt,
      options: q.type === 'mcq' ? q.options.slice(0, 5) : [],
      correctOptionIndex: q.type === 'mcq' ? (q.correctOptionIndex ?? 0) : null,
      modelAnswer: q.modelAnswer,
      userAnswer: '',
      score: null,
      feedback: '',
      gradedAt: null,
    }));

    const resources: LearningResource[] = aiRes.data.resources.map((r) => ({
      title: r.title,
      sourceName: r.sourceName,
      url: sanitizeExternalResourceUrl(r.url),
      resourceType: r.resourceType,
      verifyLink: true, // Always require verification since AI can hallucinate deep URLs
      note: r.note,
    }));

    const nextStatus = topic.status === 'new' ? 'learning' : topic.status;
    const updated = await learningRepository.updateTopic(id, {
      lesson,
      questions,
      resources,
      status: nextStatus,
      quizScore: null,
    });

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }
    return updated;
  },

  async explainTopicDifferently(
    id: string,
    style: ExplainStyle,
    force = false,
  ): Promise<{ topic: LearningTopicRecord; style: ExplainStyle; explanation: string }> {
    const topic = await this.getTopic(id);
    const cached = topic.explainVariants?.[style];
    if (!force && cached && cached.trim()) {
      return { topic, style, explanation: cached };
    }

    const styleSpec = EXPLAIN_STYLE_META[style];
    const styleInstructionMap: Record<ExplainStyle, string> = {
      simpler:
        'Explain this topic from first principles in simple, crisp everyday language without unnecessary jargon. Keep it structured in short paragraphs and bullet points.',
      deeper:
        'Go deep under the hood: internal data structures, network/memory mechanics, edge cases, failure modes, and subtle trade-offs that distinguish Staff engineers.',
      analogy:
        'Teach this concept through a vivid, memorable real-world analogy, explicitly mapping every piece of the analogy back to the real software engineering components.',
      hinglish:
        'Explain this concept naturally in conversational Hinglish (Romanized Hindi + English technical terms, like a senior Indian engineer mentoring a teammate over chai). Keep technical terms accurate in English.',
    };

    const aiRes = await generate({
      task: 'learning',
      system: `You are Abhishek Garg's personal engineering coach. Style: ${styleSpec.label}. ${styleInstructionMap[style]} Output clean Markdown (headings, bullets, short code block if helpful).`,
      prompt: `Topic: ${topic.title}
Domain: ${topic.domain} (${topic.difficulty})
Why it matters to Abhishek: ${topic.why}
Existing concept summary: ${topic.lesson?.conceptSimple ?? 'Not generated yet.'}`,
    });

    const explanation = (aiRes.text ?? '').trim();
    if (!explanation) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI returned an empty explanation.', 502);
    }

    const nextVariants = {
      ...(topic.explainVariants ?? {}),
      [style]: explanation,
    };

    const updated =
      (await learningRepository.updateTopic(id, { explainVariants: nextVariants })) ?? {
        ...topic,
        explainVariants: nextVariants,
      };

    return { topic: updated, style, explanation };
  },

  async gradeQuestionAnswer(
    topicId: string,
    input: GradeQuestionInput,
  ): Promise<{ topic: LearningTopicRecord; gradedQuestion: LearningQuestion }> {
    const topic = await this.getTopic(topicId);
    const qIdx = topic.questions.findIndex((q) => q.id === input.questionId);
    if (qIdx === -1) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Question not found on this topic.', 404);
    }

    const question = topic.questions[qIdx];
    const nowIso = new Date().toISOString();
    let score = 0;
    let feedback = '';
    let modelAnswer = question.modelAnswer;

    if (question.type === 'mcq' && question.options.length > 0 && question.correctOptionIndex !== null) {
      const numericChoice = Number(input.answer);
      const selectedIdx =
        !Number.isNaN(numericChoice) &&
        Number.isInteger(numericChoice) &&
        numericChoice >= 0 &&
        numericChoice < question.options.length
          ? numericChoice
          : question.options.findIndex(
              (opt) => opt.trim().toLowerCase() === input.answer.trim().toLowerCase(),
            );

      const isCorrect = selectedIdx === question.correctOptionIndex;
      score = isCorrect ? 100 : 0;
      const correctOptionText = question.options[question.correctOptionIndex] ?? '';
      feedback = isCorrect
        ? `Correct! "${correctOptionText}" is the right answer. ${question.modelAnswer}`
        : `Not quite. The correct option is "${correctOptionText}". ${question.modelAnswer}`;
    } else {
      const aiRes = await generate({
        task: 'learning',
        system: `You are grading a Senior/Staff software engineer's answer to a technical learning question.
Be rigorous, fair, and constructive. Award partial credit when core concepts are right.
Return strictly valid JSON: { score (0-100), feedback (specific praise + what was missed), modelAnswer (concise gold-standard answer) }.`,
        prompt: JSON.stringify({
          topicTitle: topic.title,
          questionType: question.type,
          questionPrompt: question.prompt,
          referenceModelAnswer: question.modelAnswer,
          candidateAnswer: input.answer,
        }),
        json: aiGradeAnswerSchema,
      });

      if (!aiRes.data) {
        throw new AppError(ERROR_CODES.AI_ERROR, 'AI grading returned empty response.', 502);
      }

      score = Math.round(aiRes.data.score);
      feedback = aiRes.data.feedback;
      modelAnswer = aiRes.data.modelAnswer || question.modelAnswer;
    }

    const updatedQuestion: LearningQuestion = {
      ...question,
      userAnswer: input.answer,
      score,
      feedback,
      modelAnswer,
      gradedAt: nowIso,
    };

    const nextQuestions = [...topic.questions];
    nextQuestions[qIdx] = updatedQuestion;

    const gradedScores = nextQuestions
      .map((q) => q.score)
      .filter((s): s is number => typeof s === 'number');
    const avgScore =
      gradedScores.length > 0
        ? Math.round(gradedScores.reduce((a, b) => a + b, 0) / gradedScores.length)
        : null;

    const updated = await learningRepository.updateTopic(topicId, {
      questions: nextQuestions,
      quizScore: avgScore,
    });

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }

    return { topic: updated, gradedQuestion: updatedQuestion };
  },

  async askTopicFollowUp(
    topicId: string,
    input: TopicFollowUpInput,
  ): Promise<{ topic: LearningTopicRecord; reply: LearningFollowUpMessage }> {
    const topic = await this.getTopic(topicId);
    const history = topic.followUpChat.slice(-8);

    const aiRes = await generate({
      task: 'learning',
      system: `You are a Staff Engineering tutor answering a follow-up question strictly scoped to the topic "${topic.title}" (${topic.domain}).
Be crisp, practical, and give concrete code or architecture examples when useful. If the user asks something completely unrelated to "${topic.title}", briefly answer if helpful and steer back to the topic. Use clean Markdown.`,
      prompt: `Topic Context:
- Title: ${topic.title}
- Why: ${topic.why}
- Concept Summary: ${topic.lesson?.conceptSimple ?? ''}
- How It Works: ${topic.lesson?.howItWorks ?? ''}

Recent Conversation:
${history.map((m) => `${m.role === 'user' ? 'Abhishek' : 'Coach'}: ${m.content}`).join('\n')}

Abhishek's Follow-Up Question:
${input.message}`,
    });

    const answerText = (aiRes.text ?? '').trim();
    if (!answerText) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI returned an empty follow-up answer.', 502);
    }

    const nowIso = new Date().toISOString();
    const userMsg: LearningFollowUpMessage = {
      id: `msg-u-${crypto.randomUUID().slice(0, 8)}`,
      role: 'user',
      content: input.message,
      createdAt: nowIso,
    };
    const assistantMsg: LearningFollowUpMessage = {
      id: `msg-a-${crypto.randomUUID().slice(0, 8)}`,
      role: 'assistant',
      content: answerText,
      createdAt: new Date().toISOString(),
    };

    const nextChat = [...topic.followUpChat, userMsg, assistantMsg].slice(-40);
    const updated = await learningRepository.updateTopic(topicId, {
      followUpChat: nextChat,
    });

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Learning topic not found.', 404);
    }

    return { topic: updated, reply: assistantMsg };
  },

  async submitSystemDesignAttempt(
    input: SystemDesignSubmitInput,
  ): Promise<SystemDesignAttemptRecord> {
    const spec = SYSTEM_DESIGN_TRACK.find((p) => p.slug === input.problemSlug);
    if (!spec) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Unknown system design problem.', 400);
    }

    let review: SystemDesignReview | null = null;
    let status: 'draft' | 'reviewed' = 'draft';

    if (input.requestAiReview) {
      const hasAnyContent = Object.values(input.answers).some((v) => v.trim().length > 10);
      if (!hasAnyContent) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          'Fill in at least one step of your system design before requesting an AI review.',
          400,
        );
      }

      const aiRes = await generate({
        task: 'learning',
        system: `You are a Principal Distributed Systems interviewer reviewing a Senior/Staff engineer's system design writeup.
Grade each of the 6 steps honestly (0 if blank, partial credit for solid fundamentals, 85+ for production-ready trade-off depth).
Return strictly valid JSON matching the schema with concrete bottlenecks missed and Staff-level architectural upgrades.`,
        prompt: JSON.stringify({
          problem: spec,
          candidateDesign: input.answers,
        }),
        json: aiSystemDesignReviewSchema,
      });

      if (!aiRes.data) {
        throw new AppError(ERROR_CODES.AI_ERROR, 'AI system design review returned empty data.', 502);
      }

      review = {
        ...aiRes.data,
        overallScore: Math.round(aiRes.data.overallScore),
        reviewedAt: new Date().toISOString(),
      };
      status = 'reviewed';
    }

    return learningRepository.upsertSystemDesignAttempt({
      problemSlug: spec.slug,
      problemTitle: spec.title,
      answers: input.answers,
      review,
      status,
    });
  },

  async addLearnedSkillAsDraft(input: AddDraftSkillInput) {
    return learningRepository.createDraftSkill(input);
  },

  async sendWeeklyDigest(input: SendDigestInput = { previewOnly: false }): Promise<{
    sent: boolean;
    recipient: string;
    subject: string;
    htmlPreview: string;
    messageId?: string;
    notice: string;
  }> {
    const todayDateKey = getIstDateKey();
    const [profile, allTopics] = await Promise.all([
      learningRepository.getOrCreateProfile(),
      learningRepository.listTopics(250),
    ]);

    const progress = computeProgress(allTopics, profile.weeklyGoal, todayDateKey);
    const sevenDaysAgoMs = Date.parse(`${todayDateKey}T00:00:00Z`) - 6 * 86_400_000;
    const completedTopics = allTopics
      .filter(
        (t) =>
          t.completedAt &&
          Date.parse(`${getIstDateKey(new Date(t.completedAt))}T00:00:00Z`) >= sevenDaysAgoMs,
      )
      .slice(0, 12)
      .map((t) => ({
        title: t.title,
        domain: t.domain,
        quizScore: t.quizScore,
      }));

    const env = getEnv();
    const recipient = input.toEmail || profile.digestEmail || env.ADMIN_EMAIL || '';
    const subject = `Weekly Learning Digest (${todayDateKey}) — ${progress.completedThisWeek}/${progress.weeklyGoal} topics · ${progress.streakDays}d streak`;
    const templateData = {
      weekLabel: todayDateKey,
      streakDays: progress.streakDays,
      completedThisWeek: progress.completedThisWeek,
      weeklyGoal: progress.weeklyGoal,
      averageQuizScore: progress.averageQuizScore,
      dueForReviewCount: progress.dueForReviewCount,
      completedTopics,
      weakTopics: progress.weakTopics,
      adminLearningUrl: `${getPublicSiteUrl()}${ADMIN_ROUTES.LEARNING}`,
    };

    const { html } = renderEmailBundle('learning-weekly-digest', templateData);

    if (input.previewOnly) {
      return {
        sent: false,
        recipient,
        subject,
        htmlPreview: html,
        notice: 'Rendered weekly digest preview.',
      };
    }

    if (!recipient) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Enter a digest recipient email address (or configure ADMIN_EMAIL).',
        400,
      );
    }

    if (!isMailerConfigured()) {
      return {
        sent: false,
        recipient,
        subject,
        htmlPreview: html,
        notice:
          'SMTP credentials are not configured yet — showing rendered EJS email preview instead.',
      };
    }

    const result = await sendMail({
      to: recipient,
      subject,
      template: 'learning-weekly-digest',
      data: templateData,
    });

    await learningRepository.updateProfile({ lastDigestSentAt: new Date() });

    return {
      sent: true,
      recipient,
      subject,
      htmlPreview: html,
      messageId: result.messageId,
      notice: `Weekly learning digest sent to ${recipient}.`,
    };
  },
};
