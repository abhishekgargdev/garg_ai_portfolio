import { z } from 'zod';
import { AI_PROVIDERS } from '@/constants/ai';
import {
  CHAT_CONVERSATION_STATUSES,
  CHAT_FEEDBACK_VALUES,
  CHAT_MESSAGE_ROLES,
  CHAT_TOOL_NAMES,
} from '@/constants/chatbot';
import { CONTACT_SUBJECTS } from '@/constants/contact';

export const chatButtonItemSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(80),
  variant: z.enum(['primary', 'secondary', 'ghost']).optional().default('secondary'),
  action: z.enum(['event', 'navigate', 'url', 'resume', 'prompt']),
  target: z.string().max(300).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const chatRichBlockSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    content: z.string(),
  }),
  z.object({
    type: z.literal('projectCard'),
    project: z.object({
      slug: z.string(),
      title: z.string(),
      tagline: z.string(),
      coverUrl: z.string().optional().default(''),
      techStack: z.array(z.string()).default([]),
      liveUrl: z.string().nullable().optional(),
      repoUrl: z.string().nullable().optional(),
    }),
  }),
  z.object({
    type: z.literal('skillChips'),
    groups: z.array(
      z.object({
        category: z.string(),
        skills: z.array(
          z.object({
            name: z.string(),
            level: z.string().optional(),
          }),
        ),
      }),
    ),
  }),
  z.object({
    type: z.literal('articleCard'),
    article: z.object({
      slug: z.string(),
      title: z.string(),
      excerpt: z.string(),
      category: z.string().optional().default('Engineering'),
      readingTime: z.number().optional().default(5),
      tags: z.array(z.string()).optional().default([]),
    }),
  }),
  z.object({
    type: z.literal('experienceCard'),
    items: z.array(
      z.object({
        company: z.string(),
        role: z.string(),
        location: z.string().optional().default(''),
        period: z.string(),
        summary: z.string().optional().default(''),
        technologies: z.array(z.string()).optional().default([]),
      }),
    ),
  }),
  z.object({
    type: z.literal('buttons'),
    title: z.string().optional(),
    buttons: z.array(chatButtonItemSchema).min(1).max(8),
  }),
  z.object({
    type: z.literal('form'),
    formId: z.literal('contact_query'),
    title: z.string().optional().default('Send a message to Abhishek'),
    description: z.string().optional().default(''),
    initialValues: z
      .object({
        name: z.string().optional().default(''),
        email: z.string().optional().default(''),
        subject: z.enum(CONTACT_SUBJECTS).optional().default('Other'),
        message: z.string().optional().default(''),
      })
      .optional(),
    confirmSummary: z
      .object({
        confirmToken: z.string().min(8),
        name: z.string(),
        email: z.string(),
        subject: z.enum(CONTACT_SUBJECTS),
        message: z.string(),
      })
      .optional(),
    submittedQueryId: z.string().optional(),
  }),
  z.object({
    type: z.literal('contactCard'),
    email: z.string(),
    location: z.string(),
    availability: z.string(),
    workingHoursNote: z.string().optional().default(''),
    socials: z
      .array(
        z.object({
          label: z.string(),
          url: z.string(),
        }),
      )
      .optional()
      .default([]),
  }),
]);

export const chatToolCallRecordSchema = z.object({
  id: z.string(),
  name: z.enum(CHAT_TOOL_NAMES),
  args: z.record(z.string(), z.unknown()).default({}),
  ok: z.boolean(),
  summary: z.string().optional(),
});

export const chatSourceUsedSchema = z.object({
  section: z.string(),
  id: z.string(),
  title: z.string(),
  score: z.number().optional(),
});

export const chatbotKnowledgeSchema = z.object({
  question: z.string().trim().min(3).max(280),
  answer: z.string().trim().min(3).max(2000),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  active: z.boolean().default(true),
  visibility: z.literal('public').default('public'),
});

export const chatbotSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  botName: z.string().trim().min(1).max(60),
  avatar: z.string().trim().max(400).default(''),
  persona: z.string().trim().min(10).max(1200),
  tone: z.string().trim().min(2).max(60).default('friendly-professional'),
  welcomeMessage: z.string().trim().min(5).max(400),
  suggestedQuestions: z.array(z.string().trim().min(2).max(120)).max(8),
  offTopicReply: z.string().trim().min(5).max(400),
  fallbackReply: z.string().trim().min(5).max(400),
  blockedTopics: z.array(z.string().trim().min(1).max(80)).max(30),
  privateFields: z.array(z.string().trim().min(1).max(80)).max(50),
  maxMessageChars: z.number().int().min(100).max(2000).default(500),
  maxTurnsPerConversation: z.number().int().min(5).max(100).default(30),
  rateLimit: z.object({
    perMinute: z.number().int().min(1).max(60).default(8),
    perHour: z.number().int().min(5).max(500).default(45),
  }),
  retentionDays: z.number().int().min(7).max(365).default(90),
  requireConsent: z.boolean().default(true),
  consentText: z
    .string()
    .trim()
    .max(260)
    .default('Chats are stored to improve answers and may be read by Abhishek.'),
  showOnPages: z.array(z.string().trim().min(1).max(120)).max(20).default(['/']),
  launcherDelaySeconds: z.number().int().min(0).max(60).default(4),
  workingHoursNote: z.string().trim().max(240).default(''),
  dailyAiBudget: z.number().int().min(50).max(100000).default(1500),
  killSwitch: z.boolean().default(false),
  emailNotifications: z
    .object({
      onQuery: z.boolean().default(true),
      onFlagged: z.boolean().default(true),
      onBudgetWarning: z.boolean().default(true),
    })
    .default({ onQuery: true, onFlagged: true, onBudgetWarning: true }),
  modelRouting: z.object({
    providers: z.array(z.enum(AI_PROVIDERS)).min(1),
    modelOverride: z.string().trim().max(120).default('gemini-4-hydrogen'),
  }),
});

export const chatSessionBodySchema = z.object({
  pageUrl: z.string().trim().max(300).optional().default('/'),
  referrer: z.string().trim().max(500).optional().default(''),
  device: z.enum(['mobile', 'tablet', 'desktop']).optional().default('desktop'),
  forceNew: z.boolean().optional().default(false),
  consentAccepted: z.boolean().optional().default(false),
});

export const chatButtonEventSchema = z.object({
  type: z.literal('button'),
  id: z.string().trim().min(1).max(80),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const chatMessageBodySchema = z
  .object({
    conversationId: z.string().trim().min(4).max(80),
    message: z.string().trim().min(1).max(2000).optional(),
    event: chatButtonEventSchema.optional(),
    consentAccepted: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.message || v.event), {
    message: 'Either message or event must be provided.',
  });

export const chatHistoryQuerySchema = z.object({
  conversationId: z.string().trim().min(4).max(80),
});

export const chatFeedbackBodySchema = z.object({
  messageId: z.string().trim().min(4).max(80),
  feedback: z.enum(CHAT_FEEDBACK_VALUES).nullable(),
});

export const chatRateBodySchema = z.object({
  conversationId: z.string().trim().min(4).max(80),
  rating: z.number().int().min(1).max(5),
});

export const chatDeleteConversationBodySchema = z.object({
  conversationId: z.string().trim().min(4).max(80).optional(),
});

export const chatQueryDraftSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(160),
  subject: z.enum(CONTACT_SUBJECTS).optional().default('Other'),
  message: z
    .string()
    .trim()
    .min(10, 'Message must be at least 10 characters')
    .max(4000, 'Message must be under 4000 characters'),
  website: z.string().max(120).optional().default(''),
  captchaToken: z.string().max(2048).optional().default(''),
});

export const chatConversationFlagsSchema = z.object({
  offTopic: z.boolean().default(false),
  injectionAttempt: z.boolean().default(false),
  unanswered: z.boolean().default(false),
  abusive: z.boolean().default(false),
});

export const chatMessageDtoSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  role: z.enum(CHAT_MESSAGE_ROLES),
  content: z.string(),
  blocks: z.array(chatRichBlockSchema).default([]),
  toolCalls: z.array(chatToolCallRecordSchema).default([]),
  sourcesUsed: z.array(chatSourceUsedSchema).default([]),
  quickReplies: z.array(z.string()).optional().default([]),
  feedback: z.enum(CHAT_FEEDBACK_VALUES).nullable().default(null),
  error: z.string().nullable().default(null),
  createdAt: z.string(),
});

export const chatConversationDtoSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  status: z.enum(CHAT_CONVERSATION_STATUSES),
  startedAt: z.string(),
  lastMessageAt: z.string(),
  messageCount: z.number().int().min(0),
  consentAt: z.string().nullable(),
  queryId: z.string().nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
});

export const publicChatWidgetSettingsSchema = z.object({
  enabled: z.boolean(),
  botName: z.string(),
  avatar: z.string(),
  welcomeMessage: z.string(),
  suggestedQuestions: z.array(z.string()),
  maxMessageChars: z.number().int(),
  maxTurnsPerConversation: z.number().int(),
  requireConsent: z.boolean(),
  consentText: z.string(),
  showOnPages: z.array(z.string()),
  launcherDelaySeconds: z.number().int(),
  workingHoursNote: z.string(),
});

export const adminChatListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['lastMessageAt', 'startedAt', 'messageCount', 'rating']).default('lastMessageAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  dateFrom: z.string().trim().max(40).optional(),
  dateTo: z.string().trim().max(40).optional(),
  hasQuery: z.enum(['true', 'false', 'all']).default('all'),
  unanswered: z.enum(['true', 'false', 'all']).default('all'),
  flagged: z.enum(['true', 'false', 'all']).default('all'),
  status: z.enum(['active', 'closed', 'all']).default('all'),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  country: z.string().trim().max(16).optional(),
  device: z.enum(['mobile', 'tablet', 'desktop', 'all']).default('all'),
  pageUrl: z.string().trim().max(300).optional(),
  search: z.string().trim().max(200).optional(),
});

export const adminChatUpdateSchema = z.object({
  status: z.enum(CHAT_CONVERSATION_STATUSES).optional(),
  flagged: z.boolean().optional(),
  reviewed: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  notes: z.string().max(4000).optional(),
});

export const adminChatBulkSchema = z.object({
  ids: z.array(z.string().trim().min(4).max(120)).min(1).max(200),
  action: z.enum(['delete', 'flag', 'unflag', 'mark_reviewed']),
});

export const adminChatConvertToQuerySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(160),
  subject: z.enum(CONTACT_SUBJECTS).default('Other'),
  message: z.string().trim().min(10).max(4000),
});

export const adminChatPlaygroundSchema = z.object({
  question: z.string().trim().min(2).max(1000),
  includeDrafts: z.boolean().default(false),
});

export const adminChatPrivacyActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('purge_older_than'),
    days: z.number().int().min(1).max(3650),
  }),
  z.object({
    action: z.literal('delete_visitor'),
    visitorId: z.string().trim().min(4).max(160),
  }),
  z.object({
    action: z.literal('export_visitor'),
    visitorId: z.string().trim().min(4).max(160),
  }),
]);

export const adminChatBlockVisitorSchema = z.object({
  type: z.enum(['visitorId', 'ipHash']),
  value: z.string().trim().min(4).max(160),
  reason: z.string().trim().max(300).optional().default(''),
});

export const adminChatUnblockVisitorSchema = z.object({
  id: z.string().trim().min(4).max(120),
});

export const adminChatImprovementCreateSchema = z.object({
  conversationId: z.string().trim().min(4).max(120),
  messageId: z.string().trim().min(4).max(120),
  visitorQuestion: z.string().trim().min(2).max(1000),
  wrongAnswer: z.string().trim().min(1).max(4000),
  suggestedAnswer: z.string().trim().max(4000).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const adminChatImprovementDraftSchema = z.object({
  mode: z.literal('draft_faq'),
  question: z.string().trim().min(2).max(1000),
  wrongAnswer: z.string().trim().max(4000).optional(),
});

export const adminChatImprovementResolveSchema = z.object({
  id: z.string().trim().min(4).max(120),
  status: z.enum(['open', 'resolved']),
});

export const adminChatInsightsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(365).default(30),
});

export const adminChatExportQuerySchema = adminChatListQuerySchema.extend({
  format: z.enum(['csv', 'json']).default('csv'),
});
