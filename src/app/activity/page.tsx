import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { DEFAULT_PROFILE_DATA } from '@/constants/profile';
import { PUBLIC_ROUTES } from '@/constants/routes';
import {
  PublicActivityCalendar,
} from '@/components/public/activity';
import { MaintenanceScreen } from '@/components/public/maintenance-screen';
import { EmptyState } from '@/components/ui';
import { CALENDAR_DEFAULTS } from '@/constants/calendar';
import { getTodayInTimezone, resolveValidTimezone } from '@/lib/linkedin/timezone';
import { calendarService } from '@/services/calendar.service';
import { systemSettingsService } from '@/services/system-settings.service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: `Activity Calendar · ${DEFAULT_PROFILE_DATA.fullName}`,
  description:
    'Explore published LinkedIn posts, shipped projects, technical articles, certifications, and speaking milestones from Abhishek Garg.',
  openGraph: {
    title: `Activity Calendar · ${DEFAULT_PROFILE_DATA.fullName}`,
    description:
      'Public engineering shipping log, technical articles, projects, LinkedIn posts, and career milestones.',
  },
};

export default async function PublicActivityPage() {
  const maintenance = await systemSettingsService.getMaintenanceState();
  if (maintenance.enabled) {
    return (
      <MaintenanceScreen
        siteName={maintenance.siteName}
        message={maintenance.message}
        contactEmail={maintenance.contactEmail}
      />
    );
  }

  const settings = await calendarService.getSettings();
  const timezone = resolveValidTimezone(settings.timezone || CALENDAR_DEFAULTS.TIMEZONE);
  const todayDate = getTodayInTimezone(new Date(), timezone);
  const year = Number.parseInt(todayDate.slice(0, 4), 10);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [initialEvents, initialSummary] = settings.publicEnabled
    ? await Promise.all([
        calendarService.getEvents({ from, to, visibility: 'public' }),
        calendarService.getSummary({ from, to, visibility: 'public' }),
      ])
    : [null, null];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl space-y-8 px-4 pb-28 pt-20 sm:px-6 md:pb-16 md:pt-28 focus:outline-none"
      >
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-teal)]">
            Public Activity &amp; Shipping Log
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Activity Calendar
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            A real-time timeline of published LinkedIn posts, engineering case studies, technical
            articles, certifications, and milestones. All dates displayed in {timezone}.
          </p>
        </div>

        {!settings.publicEnabled || !initialEvents || !initialSummary ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="Public Activity Calendar is currently private"
            description="This showcase is temporarily hidden by the portfolio owner. Check back soon or explore the main portfolio."
            action={
              <Link
                href={PUBLIC_ROUTES.HOME}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14]"
              >
                Return to Portfolio
              </Link>
            }
          />
        ) : (
          <PublicActivityCalendar
            initialYear={year}
            initialEvents={initialEvents}
            initialSummary={initialSummary}
            allowedTypes={settings.publicTypes}
            todayDate={todayDate}
            compact={false}
          />
        )}
      </main>
    </div>
  );
}
