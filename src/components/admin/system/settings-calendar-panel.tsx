'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, Globe, Lock, Save } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Select,
  Skeleton,
  Switch,
  useToast,
} from '@/components/ui';
import {
  CALENDAR_EVENT_TYPE_META,
  PUBLIC_SAFE_CALENDAR_TYPES,
  type PublicSafeCalendarEventType,
} from '@/constants/calendar';
import { ADMIN_ROUTES, API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type { CalendarSettingsRecord } from '@/types/calendar';
import { COMMON_TIMEZONES } from '@/components/admin/calendar/calendar-ui-helpers';

export function SettingsCalendarPanel() {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<CalendarSettingsRecord>(
    API_ROUTES.ADMIN_CALENDAR_SETTINGS,
  );

  const [publicEnabled, setPublicEnabled] = useState(true);
  const [publicTypes, setPublicTypes] = useState<PublicSafeCalendarEventType[]>([]);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data && !hydrated) {
      setPublicEnabled(data.publicEnabled);
      setPublicTypes(data.publicTypes);
      setTimezone(data.timezone);
      setHydrated(true);
    }
  }, [data, hydrated]);

  const togglePublicType = (type: PublicSafeCalendarEventType, checked: boolean) => {
    setPublicTypes((prev) => {
      if (checked) {
        return prev.includes(type) ? prev : [...prev, type];
      }
      return prev.filter((t) => t !== type);
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await http.put<CalendarSettingsRecord>(API_ROUTES.ADMIN_CALENDAR_SETTINGS, {
        publicEnabled,
        publicTypes,
        timezone,
      });
      toast.success('Public Activity Calendar settings saved');
      await mutate();
    } catch (err) {
      toast.error(
        'Failed to save calendar settings',
        err instanceof Error ? err.message : 'Check your values and retry.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (isLoading && !data) {
    return (
      <Card className="space-y-4">
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-44 w-full" />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Activity Calendar settings"
        description={error?.message ?? 'Check connection and retry.'}
        onRetry={() => void mutate()}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--accent-teal)]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Public Activity Calendar Visibility
            </h3>
          </div>
          <Badge variant={publicEnabled ? 'success' : 'neutral'}>
            {publicEnabled ? (
              <>
                <Globe className="h-3 w-3" aria-hidden="true" /> Publicly Visible
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" aria-hidden="true" /> Hidden
              </>
            )}
          </Badge>
        </div>

        <Switch
          checked={publicEnabled}
          onChange={setPublicEnabled}
          label="Show Activity Calendar on public portfolio"
          description="Controls both the Home Page Activity section and the standalone /activity SEO page."
        />

        <div className="space-y-1.5">
          <label htmlFor="cal-tz" className="text-xs font-medium text-[var(--text-secondary)]">
            Calendar Timezone (IANA)
          </label>
          <Select
            id="cal-tz"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            options={COMMON_TIMEZONES.map((tz) => ({ label: tz, value: tz }))}
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            All date groupings, heatmaps, and daily boundaries are computed in this timezone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button
            isLoading={saving}
            onClick={() => void handleSave()}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Calendar Settings
          </Button>
          <Link
            href={ADMIN_ROUTES.CALENDAR}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
          >
            <span>Open Admin Calendar</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href={PUBLIC_ROUTES.ACTIVITY}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span>Preview /activity</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Allowed Public Event Types
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Choose which public-safe sources appear to visitors. Internal data (inquiries, chat
            sessions, learning notes, cron logs, token health, drafts, and private events) is
            always stripped server-side.
          </p>
        </div>

        <div className="space-y-2">
          {PUBLIC_SAFE_CALENDAR_TYPES.map((type) => {
            const meta = CALENDAR_EVENT_TYPE_META[type];
            const checked = publicTypes.includes(type);
            return (
              <div
                key={type}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">{meta.label}</p>
                  <p className="text-xs text-[var(--text-muted)]">{meta.description}</p>
                </div>
                <Switch
                  checked={checked}
                  onChange={(next) => togglePublicType(type, next)}
                  disabled={!publicEnabled}
                />
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
