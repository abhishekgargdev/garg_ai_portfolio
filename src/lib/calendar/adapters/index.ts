import { achievementCalendarAdapter } from './achievement.adapter';
import { articleCalendarAdapter } from './article.adapter';
import { celebrationCalendarAdapter } from './celebration.adapter';
import { certificationCalendarAdapter } from './certification.adapter';
import { chatCalendarAdapter } from './chat.adapter';
import { cronCalendarAdapter } from './cron.adapter';
import { customEventCalendarAdapter } from './custom-event.adapter';
import { experienceCalendarAdapter } from './experience.adapter';
import { journeyCalendarAdapter } from './journey.adapter';
import { learningCalendarAdapter } from './learning.adapter';
import { linkedinPostCalendarAdapter } from './linkedin-post.adapter';
import { projectCalendarAdapter } from './project.adapter';
import { queryCalendarAdapter } from './query.adapter';
import { tokenCalendarAdapter } from './token.adapter';
import type { CalendarSourceAdapter } from './types';

/**
 * Central registry of all Activity Calendar event source adapters.
 * To add a new source: create one adapter file in this folder implementing CalendarSourceAdapter
 * and register it in this array.
 */
export const CALENDAR_SOURCE_ADAPTERS: readonly CalendarSourceAdapter[] = [
  linkedinPostCalendarAdapter,
  celebrationCalendarAdapter,
  customEventCalendarAdapter,
  projectCalendarAdapter,
  articleCalendarAdapter,
  achievementCalendarAdapter,
  certificationCalendarAdapter,
  experienceCalendarAdapter,
  journeyCalendarAdapter,
  queryCalendarAdapter,
  chatCalendarAdapter,
  learningCalendarAdapter,
  cronCalendarAdapter,
  tokenCalendarAdapter,
];

export * from './types';
export * from './achievement.adapter';
export * from './article.adapter';
export * from './celebration.adapter';
export * from './certification.adapter';
export * from './chat.adapter';
export * from './cron.adapter';
export * from './custom-event.adapter';
export * from './experience.adapter';
export * from './journey.adapter';
export * from './learning.adapter';
export * from './linkedin-post.adapter';
export * from './project.adapter';
export * from './query.adapter';
export * from './token.adapter';
