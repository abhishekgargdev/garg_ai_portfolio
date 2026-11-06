'use client';

import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { WEEKDAY_NAMES } from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import { Button, FormField, Input, Modal, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';

export interface BulkScheduleModalProps {
  open: boolean;
  onClose: () => void;
  selectedPostIds: string[];
  timezone: string;
  onCompleted: () => void;
}

export function BulkScheduleModal({
  open,
  onClose,
  selectedPostIds,
  timezone,
  onCompleted,
}: BulkScheduleModalProps) {
  const toast = useToast();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [preferredTime, setPreferredTime] = useState('09:00 AM IST');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleDay = (dayIndex: number) => {
    setWeekdays((prev) =>
      prev.includes(dayIndex)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayIndex)
          : prev
        : [...prev, dayIndex].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async () => {
    if (selectedPostIds.length === 0) return;
    setIsSubmitting(true);
    try {
      const res = await http.post<{
        scheduled: Array<{ id: string; title: string; scheduledDate: string }>;
        skipped: Array<{ id: string; reason: string }>;
      }>(API_ROUTES.ADMIN_LINKEDIN_POSTS_BULK, {
        postIds: selectedPostIds,
        startDate,
        weekdays,
        preferredTime: preferredTime.trim() || null,
      });

      toast.success(
        `Bulk scheduled ${res.data.scheduled.length} post(s)${res.data.skipped.length > 0 ? ` (${res.data.skipped.length} skipped)` : ''}`,
      );
      onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk scheduling failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Bulk Schedule ${selectedPostIds.length} Draft${selectedPostIds.length === 1 ? '' : 's'}`}
      description={`Spreads selected drafts across available dates in ${timezone}, automatically respecting quiet dates and daily/weekly caps.`}
    >
      <div className="space-y-4">
        <FormField label={`Start Date (${timezone})`} htmlFor="bulk-start-date" required>
          <Input
            id="bulk-start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </FormField>

        <FormField label="Allowed Weekdays">
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_NAMES.map((name, idx) => {
              const active = weekdays.includes(idx);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  aria-pressed={active}
                  className={cn(
                    'min-h-10 rounded-[var(--radius-sm)] border px-2.5 text-xs font-medium cursor-pointer transition-colors',
                    active
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                  )}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </FormField>

        <FormField
          label="Preferred Time Label (optional)"
          htmlFor="bulk-pref-time"
          hint="Displayed in calendar and reports; actual daily cron publishes at 09:00 AM IST."
        >
          <Input
            id="bulk-pref-time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
            placeholder="09:00 AM IST"
          />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            onClick={handleSubmit}
            leftIcon={<CalendarPlus className="h-4 w-4" />}
          >
            Schedule {selectedPostIds.length} Post{selectedPostIds.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
