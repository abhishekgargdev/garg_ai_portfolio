'use client';

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import {
  Button,
  Input,
  Modal,
  Select,
  Switch,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  CALENDAR_COLOR_KEYS,
  CUSTOM_EVENT_TYPES,
  type CalendarColorKey,
  type CustomCalendarEventType,
} from '@/constants/calendar';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { calendarEventCreateSchema } from '@/lib/validators/calendar';
import type { CalendarEventDto } from '@/types/calendar';

export interface CustomEventModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate: string;
  defaultType?: CustomCalendarEventType;
  editingEvent?: CalendarEventDto | null;
  onSaved: () => Promise<void>;
}

export function CustomEventModal({
  open,
  onClose,
  defaultDate,
  defaultType = 'custom',
  editingEvent,
  onSaved,
}: CustomEventModalProps) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [type, setType] = useState<CustomCalendarEventType>(defaultType);
  const [color, setColor] = useState<CalendarColorKey>('sky');
  const [link, setLink] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFieldError(null);
    if (editingEvent && editingEvent.sourceModel === 'CalendarEvent') {
      setTitle(editingEvent.title);
      setDescription(editingEvent.description ?? editingEvent.subtitle ?? '');
      setDate(editingEvent.date);
      setEndDate(editingEvent.endDate ?? '');
      setAllDay(editingEvent.allDay);
      setType(
        (CUSTOM_EVENT_TYPES.includes(editingEvent.type as CustomCalendarEventType)
          ? editingEvent.type
          : 'custom') as CustomCalendarEventType,
      );
      setColor(editingEvent.colorKey);
      setLink(editingEvent.externalUrl ?? (editingEvent.url.startsWith('http') ? editingEvent.url : ''));
      setTags(editingEvent.tags);
      setIsPublic(editingEvent.isPublic);
    } else {
      setTitle('');
      setDescription('');
      setDate(defaultDate);
      setEndDate('');
      setAllDay(true);
      setType(defaultType);
      setColor(defaultType === 'achievement' ? 'amber' : 'sky');
      setLink('');
      setTags([]);
      setIsPublic(defaultType === 'achievement');
    }
  }, [open, editingEvent, defaultDate, defaultType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      date,
      endDate: endDate.trim() || null,
      allDay,
      type,
      color,
      link: link.trim(),
      tags,
      isPublic,
    };

    const parsed = calendarEventCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setFieldError(firstIssue?.message ?? 'Please review the event fields.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingEvent && editingEvent.sourceModel === 'CalendarEvent') {
        await http.patch(API_ROUTES.ADMIN_CALENDAR_EVENT_ITEM(editingEvent.sourceId), parsed.data);
        toast.success('Custom event updated');
      } else {
        await http.post(API_ROUTES.ADMIN_CALENDAR_EVENTS, parsed.data);
        toast.success('Custom event added');
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(
        'Failed to save event',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editingEvent ? 'Edit Custom Calendar Event' : 'New Custom Calendar Event'}
      description="Track speaking engagements, launches, certifications, learning sprints, or private deadlines."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {fieldError && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
          >
            {fieldError}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="ce-title" className="text-xs font-medium text-[var(--text-secondary)]">
            Event Title *
          </label>
          <Input
            id="ce-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
            placeholder="e.g., AI Systems Engineering Tech Talk"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="ce-date" className="text-xs font-medium text-[var(--text-secondary)]">
              Start Date *
            </label>
            <Input
              id="ce-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ce-end" className="text-xs font-medium text-[var(--text-secondary)]">
              End Date (optional)
            </label>
            <Input
              id="ce-end"
              type="date"
              value={endDate}
              min={date}
              onChange={(e) => setEndDate(e.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="ce-type" className="text-xs font-medium text-[var(--text-secondary)]">
              Category
            </label>
            <Select
              id="ce-type"
              value={type}
              disabled={submitting}
              onChange={(e) => setType(e.target.value as CustomCalendarEventType)}
              options={CUSTOM_EVENT_TYPES.map((t) => ({
                label: t.charAt(0).toUpperCase() + t.slice(1),
                value: t,
              }))}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ce-color" className="text-xs font-medium text-[var(--text-secondary)]">
              Accent Color
            </label>
            <Select
              id="ce-color"
              value={color}
              disabled={submitting}
              onChange={(e) => setColor(e.target.value as CalendarColorKey)}
              options={CALENDAR_COLOR_KEYS.map((c) => ({
                label: c.charAt(0).toUpperCase() + c.slice(1),
                value: c,
              }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ce-desc" className="text-xs font-medium text-[var(--text-secondary)]">
            Description
          </label>
          <Textarea
            id="ce-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
            placeholder="Context, deliverables, or public milestone summary..."
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ce-link" className="text-xs font-medium text-[var(--text-secondary)]">
            Link URL (optional)
          </label>
          <Input
            id="ce-link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            disabled={submitting}
            placeholder="https://... or /projects/..."
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--text-secondary)]">Tags</label>
          <TagInput
            value={tags}
            onChange={setTags}
            placeholder="Add tag and press Enter"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 sm:grid-cols-2">
          <Switch
            checked={isPublic}
            onChange={setIsPublic}
            label="Visible on Public Activity Calendar"
            description="Only public custom events appear on /activity and the homepage."
          />
          <Switch
            checked={allDay}
            onChange={setAllDay}
            label="All-day event"
            description="Exports as an all-day entry in the iCal feed."
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            isLoading={submitting}
            leftIcon={<Save className="h-3.5 w-3.5" />}
          >
            {editingEvent ? 'Save Changes' : 'Create Event'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
