import type { z } from 'zod';
import type {
  CalendarColorKey,
  CalendarEventStatus,
  CalendarEventType,
  CalendarFilterVisibility,
  CalendarIconKey,
  CalendarVisibility,
  PublicSafeCalendarEventType,
} from '@/constants/calendar';
import type {
  calendarEventCreateSchema,
  calendarEventUpdateSchema,
  calendarPresetCreateSchema,
  calendarQuerySchema,
  calendarRescheduleSchema,
  calendarSettingsPatchSchema,
  calendarSummaryQuerySchema,
  generateDayPostSchema,
} from '@/lib/validators/calendar';

export type CalendarQueryInput = z.infer<typeof calendarQuerySchema>;
export type CalendarSummaryQueryInput = z.infer<typeof calendarSummaryQuerySchema>;
export type CalendarEventCreateInput = z.infer<typeof calendarEventCreateSchema>;
export type CalendarEventUpdateInput = z.infer<typeof calendarEventUpdateSchema>;
export type CalendarRescheduleInput = z.infer<typeof calendarRescheduleSchema>;
export type CalendarPresetCreateInput = z.infer<typeof calendarPresetCreateSchema>;
export type CalendarSettingsPatchInput = z.infer<typeof calendarSettingsPatchSchema>;
export type GenerateDayPostInput = z.infer<typeof generateDayPostSchema>;

export interface CalendarEventDto {
  id: string;
  type: CalendarEventType;
  title: string;
  subtitle: string;
  description?: string;
  /** Date key in configured timezone (YYYY-MM-DD) */
  date: string;
  /** Optional inclusive end date key in configured timezone (YYYY-MM-DD) for multi-day ranges */
  endDate: string | null;
  allDay: boolean;
  /** Optional exact ISO timestamp when available */
  timestamp?: string | null;
  status: CalendarEventStatus;
  colorKey: CalendarColorKey;
  iconKey: CalendarIconKey;
  tags: string[];
  /** Deep link: public URL when visibility === 'public', admin route or external URL in admin mode */
  url: string;
  /** Optional external link (e.g., live LinkedIn URL or credential verification URL) */
  externalUrl?: string | null;
  sourceModel: string;
  sourceId: string;
  isPublic: boolean;
  /** Only scheduled/unposted LinkedIn posts and custom events can be moved on the calendar */
  editable: boolean;
  needsAttention: boolean;
  meta?: Record<string, string | number | boolean | null>;
}

export interface CustomCalendarEventRecord {
  id: string;
  title: string;
  description: string;
  date: string;
  endDate: string | null;
  allDay: boolean;
  type: 'custom' | 'achievement' | 'project' | 'article' | 'learning';
  tags: string[];
  link: string;
  isPublic: boolean;
  color: CalendarColorKey;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarPresetRecord {
  id: string;
  name: string;
  types: CalendarEventType[];
  statuses: string[];
  visibility: CalendarFilterVisibility;
  onlyAttention: boolean;
  tags: string[];
}

export interface CalendarSettingsRecord {
  publicEnabled: boolean;
  publicTypes: PublicSafeCalendarEventType[];
  timezone: string;
  icalConfigured: boolean;
  icalTokenPrefix: string | null;
  icalTokenRotatedAt: string | null;
  savedPresets: CalendarPresetRecord[];
}

export interface CalendarStoredSettings {
  publicEnabled: boolean;
  publicTypes: PublicSafeCalendarEventType[];
  timezone: string;
  icalTokenHash: string | null;
  icalTokenPrefix: string | null;
  icalTokenRotatedAt: string | null;
  savedPresets: CalendarPresetRecord[];
}

export interface CalendarDaySummary {
  date: string;
  count: number;
  byType: Partial<Record<CalendarEventType, number>>;
}

export interface CalendarSummaryResponse {
  from: string;
  to: string;
  timezone: string;
  totalEvents: number;
  maxPerDay: number;
  activeDays: number;
  days: CalendarDaySummary[];
}

export interface CalendarAttentionStrip {
  upcomingScheduled: CalendarEventDto[];
  blockedItems: CalendarEventDto[];
  reviewWaiting: CalendarEventDto[];
}

export interface CalendarEventsResponse {
  from: string;
  to: string;
  timezone: string;
  visibility: CalendarVisibility;
  publicEnabled: boolean;
  events: CalendarEventDto[];
  countsByType: Partial<Record<CalendarEventType, number>>;
  availableTags: string[];
  availableSources: string[];
  quietDates: string[];
  attentionStrip?: CalendarAttentionStrip;
  presets?: CalendarPresetRecord[];
}

export interface CalendarRescheduleResult {
  event: CalendarEventDto;
  previousDate: string;
  targetDate: string;
  warnings: string[];
}
