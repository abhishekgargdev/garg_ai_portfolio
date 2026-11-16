import { CALENDAR_DEFAULTS } from '@/constants/calendar';
import { getTodayInTimezone, resolveValidTimezone } from '@/lib/linkedin/timezone';
import { calendarService } from '@/services/calendar.service';
import { PublicActivityCalendar } from './public-activity-calendar';

export interface PublicActivitySectionProps {
  compact?: boolean;
  showHeading?: boolean;
}

export async function PublicActivitySection({
  compact = true,
  showHeading = true,
}: PublicActivitySectionProps) {
  const settings = await calendarService.getSettings();
  if (!settings.publicEnabled) {
    return null;
  }

  const timezone = resolveValidTimezone(settings.timezone || CALENDAR_DEFAULTS.TIMEZONE);
  const todayDate = getTodayInTimezone(new Date(), timezone);
  const year = Number.parseInt(todayDate.slice(0, 4), 10);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [initialEvents, initialSummary] = await Promise.all([
    calendarService.getEvents({ from, to, visibility: 'public' }),
    calendarService.getSummary({ from, to, visibility: 'public' }),
  ]);

  if (!initialEvents.publicEnabled) {
    return null;
  }

  return (
    <section
      id="activity"
      aria-labelledby="public-activity-heading"
      className="space-y-6 border-t border-[var(--border-subtle)] pt-12"
    >
      {showHeading && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-teal)]">
            Public Log &amp; Shipping Cadence
          </p>
          <h2
            id="public-activity-heading"
            className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          >
            Activity Calendar
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Published engineering articles, shipped projects, LinkedIn posts, certifications, and
            speaking milestones across the year.
          </p>
        </div>
      )}

      <PublicActivityCalendar
        initialYear={year}
        initialEvents={initialEvents}
        initialSummary={initialSummary}
        allowedTypes={settings.publicTypes}
        todayDate={todayDate}
        compact={compact}
      />
    </section>
  );
}
