import type { z } from 'zod';
import type {
  ChatConversationStatus,
  ChatFeedbackValue,
  ChatMessageRole,
  ChatToolName,
} from '@/constants/chatbot';

export type { ChatConversationStatus, ChatFeedbackValue, ChatMessageRole, ChatToolName };
import type {
  chatButtonEventSchema,
  chatButtonItemSchema,
  chatConversationDtoSchema,
  chatConversationFlagsSchema,
  chatDeleteConversationBodySchema,
  chatFeedbackBodySchema,
  chatHistoryQuerySchema,
  chatMessageBodySchema,
  chatMessageDtoSchema,
  chatQueryDraftSchema,
  chatRateBodySchema,
  chatRichBlockSchema,
  chatSessionBodySchema,
  chatSourceUsedSchema,
  chatToolCallRecordSchema,
  chatbotKnowledgeSchema,
  chatbotSettingsSchema,
  publicChatWidgetSettingsSchema,
  adminChatBlockVisitorSchema,
  adminChatBulkSchema,
  adminChatConvertToQuerySchema,
  adminChatExportQuerySchema,
  adminChatImprovementCreateSchema,
  adminChatInsightsQuerySchema,
  adminChatListQuerySchema,
  adminChatPlaygroundSchema,
  adminChatPrivacyActionSchema,
  adminChatUpdateSchema,
} from '@/lib/validators/chatbot';

export type ChatButtonItem = z.infer<typeof chatButtonItemSchema>;
export type ChatRichBlock = z.infer<typeof chatRichBlockSchema>;
export type ChatToolCallRecord = z.infer<typeof chatToolCallRecordSchema>;
export type ChatSourceUsed = z.infer<typeof chatSourceUsedSchema>;
export type ChatbotKnowledgeInput = z.infer<typeof chatbotKnowledgeSchema>;
export type ChatbotSettingsData = z.infer<typeof chatbotSettingsSchema>;
export type ChatSessionBody = z.infer<typeof chatSessionBodySchema>;
export type ChatButtonEvent = z.infer<typeof chatButtonEventSchema>;
export type ChatMessageBody = z.infer<typeof chatMessageBodySchema>;
export type ChatHistoryQuery = z.infer<typeof chatHistoryQuerySchema>;
export type ChatFeedbackBody = z.infer<typeof chatFeedbackBodySchema>;
export type ChatRateBody = z.infer<typeof chatRateBodySchema>;
export type ChatDeleteConversationBody = z.infer<typeof chatDeleteConversationBodySchema>;
export type ChatQueryDraftInput = z.infer<typeof chatQueryDraftSchema>;
export type ChatConversationFlags = z.infer<typeof chatConversationFlagsSchema>;
export type ChatMessageDto = z.infer<typeof chatMessageDtoSchema>;
export type ChatConversationDto = z.infer<typeof chatConversationDtoSchema>;
export type PublicChatWidgetSettings = z.infer<typeof publicChatWidgetSettingsSchema>;

export type AdminChatListQuery = z.infer<typeof adminChatListQuerySchema>;
export type AdminChatUpdateInput = z.infer<typeof adminChatUpdateSchema>;
export type AdminChatBulkInput = z.infer<typeof adminChatBulkSchema>;
export type AdminChatConvertToQueryInput = z.infer<typeof adminChatConvertToQuerySchema>;
export type AdminChatPlaygroundInput = z.infer<typeof adminChatPlaygroundSchema>;
export type AdminChatPrivacyActionInput = z.infer<typeof adminChatPrivacyActionSchema>;
export type AdminChatBlockVisitorInput = z.infer<typeof adminChatBlockVisitorSchema>;
export type AdminChatImprovementCreateInput = z.infer<typeof adminChatImprovementCreateSchema>;
export type AdminChatInsightsQuery = z.infer<typeof adminChatInsightsQuerySchema>;
export type AdminChatExportQuery = z.infer<typeof adminChatExportQuerySchema>;

export interface ChatbotKnowledgeItem extends ChatbotKnowledgeInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminChatMessageDetail extends ChatMessageDto {
  provider: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number | null;
}

export interface AdminChatListItem {
  id: string;
  sessionId: string;
  visitorId: string;
  visitorLabel: string;
  status: ChatConversationStatus;
  isLive: boolean;
  startedAt: string;
  lastMessageAt: string;
  messageCount: number;
  pageUrl: string;
  device: 'mobile' | 'tablet' | 'desktop';
  countryCode: string;
  ipHashPrefix: string;
  queryId: string | null;
  rating: number | null;
  flags: ChatConversationFlags;
  flagged: boolean;
  reviewed: boolean;
  summary: string | null;
  tags: string[];
  firstQuestionSnippet: string;
}

export interface AdminChatListResponse {
  items: AdminChatListItem[];
  liveCount: number;
  facets: {
    countries: string[];
    pages: string[];
  };
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface AdminChatDetailResponse {
  conversation: AdminChatListItem & {
    ipHash: string;
    referrer: string;
    consentAt: string | null;
    notes: string;
    expiresAt: string;
    isVisitorBlocked: boolean;
  };
  messages: AdminChatMessageDetail[];
}

export interface AdminChatInsightsResponse {
  days: number;
  kpis: {
    conversations: number;
    messages: number;
    avgMessagesPerChat: number;
    queriesGenerated: number;
    helpfulnessRate: number | null;
    thumbsUp: number;
    thumbsDown: number;
    unansweredRate: number;
    avgLatencyMs: number;
    totalTokens: number;
    estimatedCostUsd: number;
    flaggedCount: number;
  };
  conversationsPerDay: Array<{ date: string; count: number; queries: number }>;
  topTopics: Array<{ label: string; count: number }>;
  busiestHours: Array<{ hour: string; count: number }>;
  deviceSplit: Array<{ device: string; count: number }>;
  providerUsage: Array<{ provider: string; calls: number; fallbacks: number; avgLatencyMs: number }>;
  topUnanswered: Array<{ question: string; count: number; latestConversationId: string }>;
}

export interface AdminChatPlaygroundResponse {
  answer: string;
  includeDrafts: boolean;
  sourcesUsed: ChatSourceUsed[];
  toolCalls: ChatToolCallRecord[];
  blocks: ChatRichBlock[];
  provider: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number;
  unanswered: boolean;
}

export interface ChatCoverageSectionItem {
  section: string;
  label: string;
  recordCount: number;
  status: 'good' | 'thin' | 'empty';
  recommendation: string;
  adminHref: string;
}

export interface ChatCoverageResponse {
  overallScore: number;
  sections: ChatCoverageSectionItem[];
  generatedAt: string;
}

export interface ChatbotBlockedVisitorItem {
  id: string;
  type: 'visitorId' | 'ipHash';
  value: string;
  reason: string;
  blockedBy: string;
  createdAt: string;
}

export interface ChatbotImprovementItem {
  id: string;
  conversationId: string;
  messageId: string;
  visitorQuestion: string;
  wrongAnswer: string;
  suggestedAnswer: string;
  notes: string;
  status: 'open' | 'resolved';
  createdBy: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ChatSessionResponse {
  enabled: boolean;
  settings: PublicChatWidgetSettings;
  conversation: ChatConversationDto | null;
  resumed: boolean;
}

export interface ChatSseTokenPayload {
  text: string;
}

export interface ChatSseToolStartPayload {
  id: string;
  name: ChatToolName;
  label: string;
}

export interface ChatSseToolEndPayload {
  id: string;
  name: ChatToolName;
  ok: boolean;
}

export interface ChatSseDonePayload {
  messageId: string;
  conversationId: string;
  quickReplies: string[];
  queryId?: string | null;
}

export interface ChatSseErrorPayload {
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

export type ChatSseEvent =
  | { event: 'token'; data: ChatSseTokenPayload }
  | { event: 'block'; data: ChatRichBlock }
  | { event: 'tool_start'; data: ChatSseToolStartPayload }
  | { event: 'tool_end'; data: ChatSseToolEndPayload }
  | { event: 'done'; data: ChatSseDonePayload }
  | { event: 'error'; data: ChatSseErrorPayload };

/**
 * Client-side transport abstraction so the UI never hardcodes SSE parsing or fetch internals.
 */
export interface ChatTransport {
  send(payload: ChatMessageBody): Promise<void>;
  onToken(handler: (token: string) => void): () => void;
  onBlock(handler: (block: ChatRichBlock) => void): () => void;
  onToolStart?(handler: (payload: ChatSseToolStartPayload) => void): () => void;
  onToolEnd?(handler: (payload: ChatSseToolEndPayload) => void): () => void;
  onDone?(handler: (payload: ChatSseDonePayload) => void): () => void;
  onError?(handler: (payload: ChatSseErrorPayload) => void): () => void;
  abort(): void;
  reconnect(): Promise<void>;
}
