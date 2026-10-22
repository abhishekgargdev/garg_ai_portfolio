import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { AI_PROVIDERS, type AiProviderName } from '@/constants/ai';
import { DEFAULT_CHATBOT_SETTINGS_SEED } from '@/constants/chatbot';

export interface ChatbotSettingsDocument extends Document {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'chatbot';
  enabled: boolean;
  botName: string;
  avatar: string;
  persona: string;
  tone: string;
  welcomeMessage: string;
  suggestedQuestions: string[];
  offTopicReply: string;
  fallbackReply: string;
  blockedTopics: string[];
  privateFields: string[];
  maxMessageChars: number;
  maxTurnsPerConversation: number;
  rateLimit: {
    perMinute: number;
    perHour: number;
  };
  retentionDays: number;
  requireConsent: boolean;
  consentText: string;
  showOnPages: string[];
  launcherDelaySeconds: number;
  workingHoursNote: string;
  dailyAiBudget: number;
  killSwitch: boolean;
  emailNotifications: {
    onQuery: boolean;
    onFlagged: boolean;
    onBudgetWarning: boolean;
  };
  modelRouting: {
    providers: AiProviderName[];
    modelOverride: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const chatbotSettingsSchema = new Schema<ChatbotSettingsDocument>(
  {
    singletonKey: {
      type: String,
      enum: ['chatbot'],
      default: 'chatbot',
      unique: true,
    },
    enabled: { type: Boolean, default: DEFAULT_CHATBOT_SETTINGS_SEED.enabled },
    botName: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.botName,
      trim: true,
      maxlength: 60,
    },
    avatar: { type: String, default: DEFAULT_CHATBOT_SETTINGS_SEED.avatar, maxlength: 400 },
    persona: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.persona,
      maxlength: 1200,
    },
    tone: { type: String, default: DEFAULT_CHATBOT_SETTINGS_SEED.tone, maxlength: 60 },
    welcomeMessage: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.welcomeMessage,
      maxlength: 400,
    },
    suggestedQuestions: {
      type: [String],
      default: () => [...DEFAULT_CHATBOT_SETTINGS_SEED.suggestedQuestions],
    },
    offTopicReply: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.offTopicReply,
      maxlength: 400,
    },
    fallbackReply: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.fallbackReply,
      maxlength: 400,
    },
    blockedTopics: {
      type: [String],
      default: () => [...DEFAULT_CHATBOT_SETTINGS_SEED.blockedTopics],
    },
    privateFields: {
      type: [String],
      default: () => [...DEFAULT_CHATBOT_SETTINGS_SEED.privateFields],
    },
    maxMessageChars: {
      type: Number,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.maxMessageChars,
      min: 100,
      max: 2000,
    },
    maxTurnsPerConversation: {
      type: Number,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.maxTurnsPerConversation,
      min: 5,
      max: 100,
    },
    rateLimit: {
      type: new Schema(
        {
          perMinute: {
            type: Number,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.rateLimit.perMinute,
            min: 1,
            max: 60,
          },
          perHour: {
            type: Number,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.rateLimit.perHour,
            min: 5,
            max: 500,
          },
        },
        { _id: false },
      ),
      default: () => ({ ...DEFAULT_CHATBOT_SETTINGS_SEED.rateLimit }),
    },
    retentionDays: {
      type: Number,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.retentionDays,
      min: 7,
      max: 365,
    },
    requireConsent: {
      type: Boolean,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.requireConsent,
    },
    consentText: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.consentText,
      maxlength: 260,
    },
    showOnPages: {
      type: [String],
      default: () => [...DEFAULT_CHATBOT_SETTINGS_SEED.showOnPages],
    },
    launcherDelaySeconds: {
      type: Number,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.launcherDelaySeconds,
      min: 0,
      max: 60,
    },
    workingHoursNote: {
      type: String,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.workingHoursNote,
      maxlength: 240,
    },
    dailyAiBudget: {
      type: Number,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.dailyAiBudget,
      min: 50,
      max: 100000,
    },
    killSwitch: {
      type: Boolean,
      default: DEFAULT_CHATBOT_SETTINGS_SEED.killSwitch,
    },
    emailNotifications: {
      type: new Schema(
        {
          onQuery: {
            type: Boolean,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onQuery,
          },
          onFlagged: {
            type: Boolean,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onFlagged,
          },
          onBudgetWarning: {
            type: Boolean,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onBudgetWarning,
          },
        },
        { _id: false },
      ),
      default: () => ({ ...DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications }),
    },
    modelRouting: {
      type: new Schema(
        {
          providers: {
            type: [String],
            enum: AI_PROVIDERS,
            default: () => [...DEFAULT_CHATBOT_SETTINGS_SEED.modelRouting.providers],
          },
          modelOverride: {
            type: String,
            default: DEFAULT_CHATBOT_SETTINGS_SEED.modelRouting.modelOverride,
            maxlength: 120,
          },
        },
        { _id: false },
      ),
      default: () => ({ ...DEFAULT_CHATBOT_SETTINGS_SEED.modelRouting }),
    },
  },
  {
    collection: 'chatbot_settings',
    timestamps: true,
  },
);

export const ChatbotSettingsModel: Model<ChatbotSettingsDocument> =
  (mongoose.models.ChatbotSettings as Model<ChatbotSettingsDocument>) ||
  mongoose.model<ChatbotSettingsDocument>('ChatbotSettings', chatbotSettingsSchema);
