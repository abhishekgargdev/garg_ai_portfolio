import type { z } from 'zod';
import type {
  ExplainStyle,
  LearningCoachStatus,
  LearningDifficulty,
  LearningDomain,
  LearningTopicCategory,
} from '@/constants/learning';
import type {
  addDraftSkillInputSchema,
  dailyMixSchema,
  domainRatingSchema,
  explainTopicInputSchema,
  generateDailyTopicsSchema,
  gradeQuestionInputSchema,
  learningFollowUpMessageSchema,
  learningLessonSchema,
  learningQuestionSchema,
  learningResourceSchema,
  listTopicsQuerySchema,
  sendDigestInputSchema,
  systemDesignSubmitSchema,
  topicFollowUpInputSchema,
  updateLearningSettingsSchema,
  updateLearningTopicSchema,
} from '@/lib/validators/learning';

export type DomainRating = z.infer<typeof domainRatingSchema>;
export type DailyTopicMix = z.infer<typeof dailyMixSchema>;
export type UpdateLearningSettingsInput = z.infer<typeof updateLearningSettingsSchema>;
export type GenerateDailyTopicsInput = z.infer<typeof generateDailyTopicsSchema>;
export type LearningLesson = z.infer<typeof learningLessonSchema>;
export type LearningQuestion = z.infer<typeof learningQuestionSchema>;
export type LearningResource = z.infer<typeof learningResourceSchema>;
export type LearningFollowUpMessage = z.infer<typeof learningFollowUpMessageSchema>;
export type UpdateLearningTopicInput = z.infer<typeof updateLearningTopicSchema>;
export type ExplainTopicInput = z.infer<typeof explainTopicInputSchema>;
export type GradeQuestionInput = z.infer<typeof gradeQuestionInputSchema>;
export type TopicFollowUpInput = z.infer<typeof topicFollowUpInputSchema>;
export type SystemDesignSubmitInput = z.infer<typeof systemDesignSubmitSchema>;
export type AddDraftSkillInput = z.infer<typeof addDraftSkillInputSchema>;
export type SendDigestInput = z.infer<typeof sendDigestInputSchema>;
export type ListTopicsQuery = z.infer<typeof listTopicsQuerySchema>;

export interface LearningProfileRecord {
  id: string;
  domains: DomainRating[];
  strengths: string[];
  weakAreas: string[];
  emergingTech: string[];
  architectureGaps: string[];
  dailyMix: DailyTopicMix;
  weeklyGoal: number;
  weeklyDigestEnabled: boolean;
  digestEmail: string;
  lastAnalyzedAt: string | null;
  lastDigestSentAt: string | null;
  updatedAt: string;
}

export interface LearningTopicRecord {
  id: string;
  title: string;
  normalizedTitle: string;
  category: LearningTopicCategory;
  difficulty: LearningDifficulty;
  domain: LearningDomain;
  why: string;
  estimatedMinutes: number;
  status: LearningCoachStatus;
  scheduledDate: string; // YYYY-MM-DD (IST)
  reviewStage: number; // 0 = never completed, 1 = 3d, 2 = 7d, 3 = 21d
  lesson: LearningLesson | null;
  explainVariants: Partial<Record<ExplainStyle, string>>;
  questions: LearningQuestion[];
  resources: LearningResource[];
  followUpChat: LearningFollowUpMessage[];
  notes: string;
  quizScore: number | null;
  completedAt: string | null;
  nextReviewAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SystemDesignStepFeedback {
  stepKey: 'requirements' | 'estimates' | 'api' | 'dataModel' | 'architecture' | 'tradeoffs';
  score: number;
  feedback: string;
}

export interface SystemDesignReview {
  overallScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  staffLevelUpgrades: string[];
  stepFeedback: SystemDesignStepFeedback[];
  reviewedAt: string;
}

export interface SystemDesignAttemptRecord {
  id: string;
  problemSlug: string;
  problemTitle: string;
  answers: {
    requirements: string;
    estimates: string;
    api: string;
    dataModel: string;
    architecture: string;
    tradeoffs: string;
  };
  review: SystemDesignReview | null;
  status: 'draft' | 'reviewed';
  updatedAt: string;
  createdAt: string;
}

export interface LearningHeatmapDay {
  dateKey: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface LearningProgressSummary {
  streakDays: number;
  longestStreakDays: number;
  weeklyGoal: number;
  completedThisWeek: number;
  totalCompleted: number;
  totalTopics: number;
  dueForReviewCount: number;
  averageQuizScore: number | null;
  weakTopics: Array<{
    id: string;
    title: string;
    domain: LearningDomain;
    quizScore: number | null;
    status: LearningCoachStatus;
  }>;
  heatmap: LearningHeatmapDay[];
}

export interface LearningWorkspacePayload {
  profile: LearningProfileRecord;
  todayDateKey: string;
  todayTopics: LearningTopicRecord[];
  dueReviewTopics: LearningTopicRecord[];
  allTopics: LearningTopicRecord[];
  systemDesignAttempts: SystemDesignAttemptRecord[];
  progress: LearningProgressSummary;
}
