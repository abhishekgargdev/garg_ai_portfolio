import type { z } from 'zod';
import type { AiProviderName, AiTaskType } from '@/constants/ai';

export interface ProviderCallInput {
  apiKey: string;
  system?: string;
  prompt: string;
  expectJson?: boolean;
  temperature?: number;
  maxTokens?: number;
  modelOverride?: string;
}

export interface ProviderCallOutput {
  text: string;
  modelName: string;
  tokens?: number;
}

export interface AiGenerateOptions<TSchema extends z.ZodTypeAny | undefined = undefined> {
  task: AiTaskType;
  system?: string;
  prompt: string;
  json?: TSchema;
  temperature?: number;
  maxTokens?: number;
  modelOverride?: string;
}

export interface AiGenerateResult<TData = undefined> {
  text?: string;
  data?: TData;
  provider: AiProviderName;
  keyIndex: string;
  modelName: string;
  tokens?: number;
  latencyMs: number;
}

export class ProviderQuotaError extends Error {
  public readonly statusCode: number;
  public readonly isDeadKey: boolean;

  constructor(message: string, statusCode: number, isDeadKey = false) {
    super(message);
    this.name = 'ProviderQuotaError';
    this.statusCode = statusCode;
    this.isDeadKey = isDeadKey;
  }
}
