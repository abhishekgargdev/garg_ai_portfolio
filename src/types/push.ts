import type { z } from 'zod';
import type { PushEventType } from '@/constants/push';
import type {
  pushQuietHoursSchema,
  pushSubscribeSchema,
  pushTestSchema,
  pushUpdateSubscriptionSchema,
} from '@/lib/validators/push';

export type PushQuietHours = z.infer<typeof pushQuietHoursSchema>;
export type PushSubscribeInput = z.infer<typeof pushSubscribeSchema>;
export type PushUpdateSubscriptionInput = z.infer<typeof pushUpdateSubscriptionSchema>;
export type PushTestInput = z.infer<typeof pushTestSchema>;

export interface PushSubscriptionDto {
  id: string;
  endpointHost: string;
  endpointSuffix: string;
  deviceLabel: string;
  userAgent: string;
  enabled: boolean;
  preferences: Record<PushEventType, boolean>;
  quietHours: PushQuietHours;
  failureCount: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPushSubscription extends PushSubscriptionDto {
  endpoint: string;
  keysEnc: string;
}

export interface SendPushInput {
  eventType: PushEventType;
  title: string;
  body: string;
  url: string;
  tag?: string;
  badgeCount?: number;
  bypassRateLimit?: boolean;
  bypassQuietHours?: boolean;
  onlySubscriptionId?: string;
}

export interface SendPushResult {
  attempted: number;
  delivered: number;
  removed: number;
  skippedQuietHours: number;
  skippedRateLimit: boolean;
  configured: boolean;
}
