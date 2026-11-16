'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Lock,
  Send,
  Trash2,
} from 'lucide-react';
import { Badge, Button, ConfirmDialog, Drawer, Input, useToast } from '@/components/ui';
import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type { CalendarEventDto } from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  formatReadableDateKey,
  getStatusBadgeVariant,
  getStatusLabel,
} from './calendar-ui-helpers';

export interface CalendarEventDrawerProps {
  event: CalendarEventDto | null;
  onClose: () => void;
  onEditCustomEvent: (event: CalendarEventDto) => void;
  onRescheduleEvent: (event: CalendarEventDto, targetDate: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function CalendarEventDrawer({
  event,
  onClose,
  onEditCustomEvent,
  onRescheduleEvent,
  onRefresh,
}: CalendarEventDrawerProps) {
  const toast = useToast();
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduling, setRescheduling] = useState(false);
  const [approving, setApproving] = useState(false);
  const [postingNow, setPostingNow] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  useEffect(() => {
    setRescheduleDate(event?.date ?? '');
  }, [event?.id, event?.date]);

  if (!event) {
    return (
      <Drawer open={false} onClose={onClose} title="">
        <div />
      </Drawer>
    );
  }

  const meta = CALENDAR_EVENT_TYPE_META[event.type];
  const Icon = CALENDAR_ICON_MAP[event.iconKey];
  const color = CALENDAR_COLOR_CLASSES[event.colorKey];
  const isLinkedin = event.sourceModel === 'LinkedinPost';
  const isCustom = event.sourceModel === 'CalendarEvent';
  const canApprove =
    isLinkedin &&
    (event.status === 'auto_draft' || event.status === 'draft' || event.status === 'scheduled');
  const canPostNow =
    isLinkedin && event.status !== 'posted' && event.status !== 'rejected';

  const handleApprove = async () => {
    setApproving(true);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_POST_APPROVE(event.sourceId), {
        scheduledDate: rescheduleDate || event.date,
        autopilot: false,
      });
      toast.success('LinkedIn post approved');
      await onRefresh();
      onClose();
    } catch (err) {
      toast.error(
        'Could not approve post',
        err instanceof Error ? err.message : 'Please check safety requirements.',
      );
    } finally {
      setApproving(false);
    }
  };

  const handlePostNow = async () => {
    setPostingNow(true);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_POST_PUBLISH(event.sourceId));
      toast.success('Published to LinkedIn');
      setConfirmPublishOpen(false);
      await onRefresh();
      onClose();
    } catch (err) {
      toast.error(
        'Publish failed',
        err instanceof Error ? err.message : 'Check LinkedIn connection and retry.',
      );
    } finally {
      setPostingNow(false);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduleDate || rescheduleDate === event.date) return;
    setRescheduling(true);
    try {
      await onRescheduleEvent(event, rescheduleDate);
      onClose();
    } finally {
      setRescheduling(false);
    }
  };

  const handleDeleteCustom = async () => {
    setDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_CALENDAR_EVENT_ITEM(event.sourceId));
      toast.success('Custom event deleted');
      setConfirmDeleteOpen(false);
      await onRefresh();
      onClose();
    } catch (err) {
      toast.error(
        'Delete failed',
        err instanceof Error ? err.message : 'Unable to delete event.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Drawer
        open={Boolean(event)}
        onClose={onClose}
        title={event.title}
        description={`${meta.label} · ${formatReadableDateKey(event.date)}${event.endDate && event.endDate !== event.date ? ` → ${formatReadableDateKey(event.endDate)}` : ''}`}
        size="md"
      >
        <div className="space-y-5">
          {/* Type, status, and visibility summary */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-semibold ${color.chip}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{meta.label}</span>
            </span>
            <Badge variant={getStatusBadgeVariant(event.status)}>
              {getStatusLabel(event.status)}
            </Badge>
            <Badge variant="neutral">
              {event.isPublic ? (
                <>
                  <Globe className="h-3 w-3" aria-hidden="true" /> Public
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" aria-hidden="true" /> Admin Only
                </>
              )}
            </Badge>
          </div>

          {event.subtitle && (
            <p className="text-sm font-medium text-[var(--text-primary)]">{event.subtitle}</p>
          )}

          {event.description && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
              {event.description}
            </div>
          )}

          {/* Metadata table */}
          <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">Date</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
                {event.date}
                {event.endDate && event.endDate !== event.date ? ` – ${event.endDate}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Source</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                {event.sourceModel}
              </dd>
            </div>
            {event.tags.length > 0 && (
              <div className="col-span-2">
                <dt className="text-[var(--text-muted)]">Tags</dt>
                <dd className="mt-1 text-xs text-[var(--text-secondary)]">
                  {event.tags.map((t) => `#${t}`).join(' · ')}
                </dd>
              </div>
            )}
          </dl>

          {/* Reschedule control for editable events */}
          {event.editable && (
            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
              <label
                htmlFor="drawer-reschedule-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                <span>Reschedule Date</span>
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="drawer-reschedule-date"
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="flex-1"
                />
                <Button
                  size="sm"
                  isLoading={rescheduling}
                  disabled={!rescheduleDate || rescheduleDate === event.date}
                  onClick={() => void handleReschedule()}
                >
                  Move
                </Button>
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Actions
            </p>
            <div className="flex flex-wrap gap-2">
              {isCustom && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onEditCustomEvent(event)}
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                >
                  Edit Event
                </Button>
              )}

              {canApprove && (
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={approving}
                  onClick={() => void handleApprove()}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                >
                  Approve
                </Button>
              )}

              {canPostNow && (
                <Button
                  size="sm"
                  isLoading={postingNow}
                  onClick={() => setConfirmPublishOpen(true)}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  Post Now
                </Button>
              )}

              {event.url && event.url.startsWith('/') && (
                <Link
                  href={event.url}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
                >
                  <span>Open Source Page</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}

              {event.externalUrl && (
                <a
                  href={event.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-teal)] hover:brightness-110"
                >
                  <span>{isLinkedin ? 'Open on LinkedIn' : 'Open Link'}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}

              {isCustom && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmDeleteOpen(true)}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Delete
                </Button>
              )}
            </div>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteCustom}
        isLoading={deleting}
        title="Delete custom calendar event?"
        description={`"${event.title}" will be permanently removed from your calendar.`}
        confirmLabel="Delete Event"
        isDanger
      />

      <ConfirmDialog
        open={confirmPublishOpen}
        onClose={() => setConfirmPublishOpen(false)}
        onConfirm={handlePostNow}
        isLoading={postingNow}
        title="Publish LinkedIn post now?"
        description={`"${event.title}" will be posted immediately to your connected LinkedIn account.`}
        confirmLabel="Publish Now"
        isDanger={false}
      />
    </>
  );
}
