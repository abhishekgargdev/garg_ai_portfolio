import { SPACED_REPETITION_INTERVAL_DAYS } from '@/constants/learning';
import type { LearningHeatmapDay } from '@/types/learning';

/**
 * Returns the current date string (YYYY-MM-DD) in Asia/Kolkata (IST, UTC+05:30).
 */
export function getIstDateKey(date = new Date()): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const shifted = new Date(date.getTime() + istOffsetMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Normalizes a topic title for duplicate detection across completed & scheduled history.
 */
export function normalizeTopicTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Computes the next spaced-repetition review date using the 3 -> 7 -> 21 day schedule.
 * Stage 0 -> first completion (+3 days, stage 1)
 * Stage 1 -> second completion (+7 days, stage 2)
 * Stage 2 -> third completion (+21 days, stage 3)
 * Stage 3+ -> mastered (nextReviewAt = null)
 */
export function computeNextSpacedReview(
  currentReviewStage: number,
  completedAt = new Date(),
): { nextReviewStage: number; nextReviewAt: Date | null } {
  if (currentReviewStage >= SPACED_REPETITION_INTERVAL_DAYS.length) {
    return {
      nextReviewStage: currentReviewStage + 1,
      nextReviewAt: null,
    };
  }

  const days = SPACED_REPETITION_INTERVAL_DAYS[Math.max(0, currentReviewStage)];
  const next = new Date(completedAt.getTime() + days * 24 * 60 * 60 * 1000);
  return {
    nextReviewStage: currentReviewStage + 1,
    nextReviewAt: next,
  };
}

/**
 * Computes current consecutive-day streak and longest streak from a list of IST YYYY-MM-DD completion dates.
 */
export function computeLearningStreaks(
  completedDateKeys: string[],
  todayKey = getIstDateKey(),
): { currentStreak: number; longestStreak: number } {
  const uniqueDays = Array.from(new Set(completedDateKeys.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  if (uniqueDays.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const toDayNumber = (key: string) => Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);
  const daySet = new Set(uniqueDays.map(toDayNumber));
  const todayNum = toDayNumber(todayKey);

  // Current streak counts backward from today (or yesterday if user hasn't finished today yet)
  let cursor = daySet.has(todayNum) ? todayNum : daySet.has(todayNum - 1) ? todayNum - 1 : -1;
  let currentStreak = 0;
  while (cursor !== -1 && daySet.has(cursor)) {
    currentStreak += 1;
    cursor -= 1;
  }

  // Longest streak over full history
  const sortedNums = Array.from(daySet).sort((a, b) => a - b);
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < sortedNums.length; i += 1) {
    if (sortedNums[i] === sortedNums[i - 1] + 1) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  return { currentStreak, longestStreak };
}

/**
 * Builds an N-day (default 84 days = 12 weeks) heatmap array ending on `todayKey`.
 */
export function buildLearningHeatmap(
  completedDateKeys: string[],
  days = 84,
  todayKey = getIstDateKey(),
): LearningHeatmapDay[] {
  const counts = new Map<string, number>();
  for (const key of completedDateKeys) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const result: LearningHeatmapDay[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(todayMs - offset * 86_400_000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${day}`;
    const count = counts.get(dateKey) ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    result.push({ dateKey, count, level });
  }

  return result;
}

/**
 * Validates that an AI-suggested resource URL is strictly http/https (blocks javascript:, data:, etc.).
 */
export function sanitizeExternalResourceUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}
