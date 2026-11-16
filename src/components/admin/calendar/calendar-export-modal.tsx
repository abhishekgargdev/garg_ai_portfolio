'use client';

import { useState } from 'react';
import {
  CalendarSync,
  Check,
  Copy,
  Download,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Badge, Button, ConfirmDialog, Modal, useToast } from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type { CalendarSettingsRecord } from '@/types/calendar';

export interface CalendarExportModalProps {
  open: boolean;
  onClose: () => void;
  settings: CalendarSettingsRecord | null;
  csvExportUrl: string;
  onSettingsUpdated: (settings: CalendarSettingsRecord) => void;
}

export function CalendarExportModal({
  open,
  onClose,
  settings,
  csvExportUrl,
  onSettingsUpdated,
}: CalendarExportModalProps) {
  const toast = useToast();
  const [freshIcsUrl, setFreshIcsUrl] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleRotateToken = async () => {
    setRotating(true);
    try {
      const res = await http.post<{ token: string; feedUrl: string; settings: CalendarSettingsRecord }>(
        API_ROUTES.ADMIN_CALENDAR_SETTINGS,
      );
      if (res.data) {
        setFreshIcsUrl(res.data.feedUrl);
        onSettingsUpdated(res.data.settings);
      }
      setConfirmRotateOpen(false);
      toast.success('Private iCal URL rotated', 'Copy the new URL now — it is only shown once.');
    } catch (err) {
      toast.error(
        'Failed to rotate iCal token',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setRotating(false);
    }
  };

  const handleCopy = async () => {
    if (!freshIcsUrl) return;
    try {
      await navigator.clipboard.writeText(freshIcsUrl);
      setCopied(true);
      toast.success('iCal feed URL copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Clipboard permission denied', 'Select and copy the URL manually.');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="lg"
        title="Export & Subscribe"
        description="Subscribe to your private RFC 5545 iCal feed in Apple Calendar or Google Calendar, or download the currently filtered view as CSV."
      >
        <div className="space-y-6">
          {/* Private iCal Feed */}
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarSync className="h-4 w-4 text-[var(--accent-teal)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Private iCal Subscription (.ics)
                </h3>
              </div>
              <Badge variant={settings?.icalConfigured ? 'success' : 'neutral'}>
                {settings?.icalConfigured ? 'Token Active' : 'Not Generated'}
              </Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Authenticated by a SHA-256 hashed secret token. Only the hash is stored in MongoDB, so
              the raw URL is shown once immediately after generation or rotation.
            </p>

            {settings?.icalTokenPrefix && !freshIcsUrl && (
              <p className="text-xs text-[var(--text-muted)]">
                Active token prefix:{' '}
                <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  {settings.icalTokenPrefix}••••••••
                </code>
                {settings.icalTokenRotatedAt && (
                  <span className="ml-2">
                    (rotated {new Date(settings.icalTokenRotatedAt).toLocaleDateString()})
                  </span>
                )}
              </p>
            )}

            {freshIcsUrl && (
              <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-teal)]">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy this URL now — it will not be displayed again after closing.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    readOnly
                    value={freshIcsUrl}
                    aria-label="Private iCal feed URL"
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleCopy()}
                    leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  >
                    {copied ? 'Copied' : 'Copy URL'}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {settings?.icalConfigured ? (
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={rotating}
                  onClick={() => setConfirmRotateOpen(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Rotate Private URL
                </Button>
              ) : (
                <Button
                  size="sm"
                  isLoading={rotating}
                  onClick={() => void handleRotateToken()}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Generate Private iCal URL
                </Button>
              )}
            </div>
          </div>

          {/* Filtered CSV Download */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Filtered CSV Export
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Exports the current date window and active filters with spreadsheet formula neutralization.
              </p>
            </div>
            <a
              href={csvExportUrl}
              download
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14] hover:brightness-105"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download CSV</span>
            </a>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmRotateOpen}
        onClose={() => setConfirmRotateOpen(false)}
        onConfirm={handleRotateToken}
        isLoading={rotating}
        title="Rotate private iCal URL?"
        description="Rotating immediately invalidates the previous token. Any calendar apps subscribed to the old URL will need to be updated."
        confirmLabel="Rotate Token"
        isDanger
      />
    </>
  );
}
