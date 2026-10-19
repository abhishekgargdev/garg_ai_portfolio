export const AI_PROVIDERS = ['gemini', 'grok', 'nvidia'] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

export const AI_TASKS = [
  'content-suggest',
  'linkedin-post',
  'image-prompt',
  'article',
  'resume',
  'learning',
  'email-reply',
  'json-extract',
  'chatbot',
] as const;
export type AiTaskType = (typeof AI_TASKS)[number];

export const DEFAULT_AI_ROUTING: Record<AiTaskType, AiProviderName[]> = {
  'content-suggest': ['gemini', 'grok', 'nvidia'],
  'linkedin-post': ['gemini', 'grok', 'nvidia'],
  'image-prompt': ['gemini', 'grok', 'nvidia'],
  article: ['gemini', 'grok', 'nvidia'],
  resume: ['gemini', 'grok', 'nvidia'],
  learning: ['gemini', 'grok', 'nvidia'],
  'email-reply': ['gemini', 'grok', 'nvidia'],
  'json-extract': ['gemini', 'grok', 'nvidia'],
  chatbot: ['gemini', 'grok', 'nvidia'],
};

export const AI_REQUEST_TIMEOUT_MS = 25_000;
export const AI_COOLDOWN_MINUTES = 10;
