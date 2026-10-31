import { z } from 'zod';
import {
  EXPLAIN_STYLES,
  LEARNING_COACH_STATUSES,
  LEARNING_DIFFICULTIES,
  LEARNING_DOMAINS,
  LEARNING_QUESTION_TYPES,
  LEARNING_TOPIC_CATEGORIES,
} from '@/constants/learning';

export const domainRatingSchema = z.object({
  domain: z.enum(LEARNING_DOMAINS),
  selfRating: z.coerce.number().min(0).max(100),
  aiEstimatedDepth: z.coerce.number().min(0).max(100),
  notes: z.string().trim().max(260).optional().default(''),
});

export const dailyMixSchema = z
  .object({
    currentStack: z.coerce.number().int().min(0).max(5).default(2),
    systemDesign: z.coerce.number().int().min(0).max(5).default(1),
    emergingTech: z.coerce.number().int().min(0).max(5).default(1),
    targetCompany: z.coerce.number().int().min(0).max(5).default(1),
  })
  .refine(
    (m) => {
      const total = m.currentStack + m.systemDesign + m.emergingTech + m.targetCompany;
      return total >= 1 && total <= 8;
    },
    { message: 'Total daily topics across categories must be between 1 and 8.' },
  );

export const updateLearningSettingsSchema = z.object({
  domains: z.array(domainRatingSchema).length(LEARNING_DOMAINS.length).optional(),
  dailyMix: dailyMixSchema.optional(),
  weeklyGoal: z.coerce.number().int().min(1).max(35).optional(),
  weeklyDigestEnabled: z.boolean().optional(),
  digestEmail: z.string().trim().email().or(z.literal('')).optional(),
});

export const generateDailyTopicsSchema = z.object({
  mix: dailyMixSchema.optional(),
  force: z.boolean().optional().default(false),
});

export const learningLessonSchema = z.object({
  conceptSimple: z.string().default(''),
  whyItMatters: z.string().default(''),
  howItWorks: z.string().default(''),
  mermaidDiagram: z.string().default(''),
  codeExample: z.object({
    language: z.string().default('typescript'),
    title: z.string().default(''),
    code: z.string().default(''),
    explanation: z.string().default(''),
  }),
  realWorldAtScale: z.string().default(''),
  commonMistakes: z.array(z.string()).default([]),
  applyInMyProject: z.object({
    projectName: z.string().default(''),
    suggestion: z.string().default(''),
  }),
  interviewAngle: z.string().default(''),
});

export const learningQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.enum(LEARNING_QUESTION_TYPES),
  prompt: z.string().trim().min(3),
  options: z.array(z.string()).default([]),
  correctOptionIndex: z.number().int().min(0).max(5).nullable().optional().default(null),
  modelAnswer: z.string().default(''),
  userAnswer: z.string().default(''),
  score: z.number().min(0).max(100).nullable().optional().default(null),
  feedback: z.string().default(''),
  gradedAt: z.string().nullable().optional().default(null),
});

export const learningResourceSchema = z.object({
  title: z.string().trim().min(1).max(180),
  sourceName: z.string().trim().max(120).default('Official Docs'),
  url: z.string().trim().max(500).default(''),
  resourceType: z.enum(['docs', 'paper', 'guide', 'spec', 'book']).default('docs'),
  verifyLink: z.boolean().default(true),
  note: z.string().trim().max(240).default(''),
});

export const learningFollowUpMessageSchema = z.object({
  id: z.string().trim().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1),
  createdAt: z.string(),
});

export const updateLearningTopicSchema = z.object({
  status: z.enum(LEARNING_COACH_STATUSES).optional(),
  notes: z.string().max(12_000).optional(),
});

export const explainTopicInputSchema = z.object({
  style: z.enum(EXPLAIN_STYLES),
  force: z.boolean().optional().default(false),
});

export const gradeQuestionInputSchema = z.object({
  questionId: z.string().trim().min(1),
  answer: z.string().trim().min(1, 'Please enter an answer before grading.').max(6000),
});

export const topicFollowUpInputSchema = z.object({
  message: z.string().trim().min(2, 'Enter a question to ask.').max(2000),
});

export const systemDesignSubmitSchema = z.object({
  problemSlug: z.string().trim().min(2).max(80),
  answers: z.object({
    requirements: z.string().trim().max(5000).default(''),
    estimates: z.string().trim().max(5000).default(''),
    api: z.string().trim().max(5000).default(''),
    dataModel: z.string().trim().max(5000).default(''),
    architecture: z.string().trim().max(6000).default(''),
    tradeoffs: z.string().trim().max(5000).default(''),
  }),
  requestAiReview: z.boolean().optional().default(true),
});

export const addDraftSkillInputSchema = z.object({
  skillName: z.string().trim().min(2, 'Skill name is required').max(64),
  categoryName: z.string().trim().min(2).max(80).default('Recently Learned (Draft)'),
  level: z.coerce.number().int().min(1).max(100).default(70),
  topicId: z.string().trim().optional(),
});

export const sendDigestInputSchema = z.object({
  toEmail: z.string().trim().email().optional(),
  previewOnly: z.boolean().optional().default(false),
});

export const listTopicsQuerySchema = z.object({
  status: z.enum(['all', ...LEARNING_COACH_STATUSES]).optional().default('all'),
  category: z.enum(['all', ...LEARNING_TOPIC_CATEGORIES]).optional().default('all'),
  difficulty: z.enum(['all', ...LEARNING_DIFFICULTIES]).optional().default('all'),
  q: z.string().trim().max(120).optional().default(''),
});
