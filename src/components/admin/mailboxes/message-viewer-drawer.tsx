'use client';

import { useState } from 'react';
import {
  Archive,
  ImageOff,
  Image as ImageIcon,
  Paperclip,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  ErrorState,
  Skeleton,
} from '@/components/ui';
import { MAILBOX_COLOR_TAGS } from '@/constants/mailboxes';
import { buildSandboxedEmailDocument } from '@/lib/mailboxes/sanitize';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { MailboxMessageDetail } from '@/types/mailboxes';

export interface MessageViewerDrawerProps {
  open: boolean;
  onClose: () => void;
  message: MailboxMessageDetail | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onQuickAction: (action: 'trash' | 'archive') => Promise<void>;
  onCreateRuleFromSender: (fromEmail: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageViewerDrawer({
  open,
  onClose,
  message,
  isLoading,
  error,
  onRetry,
  onQuickAction,
  onCreateRuleFromSender,
}: MessageViewerDrawerProps) {
  const [showRemoteImages, setShowRemoteImages] = useState(false);
  const [pendingAction, setPendingAction] = useState<'trash' | 'archive' | null>(null);
  const [isActing, setIsActing] = useState(false);

  const handleClose = () => {
    setShowRemoteImages(false);
    setPendingAction(null);
    onClose();
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setIsActing(true);
    try {
      await onQuickAction(pendingAction);
      setPendingAction(null);
      handleClose();
    } finally {
      setIsActing(false);
    }
  };

  const colorInfo = message
    ? MAILBOX_COLOR_TAGS.find((c) => c.id === message.accountColorTag) ?? MAILBOX_COLOR_TAGS[0]
    : MAILBOX_COLOR_TAGS[0];

  const htmlContent = message
    ? showRemoteImages
      ? message.sanitizedHtmlWithRemoteImages
      : message.sanitizedHtml
    : '';

  return (
    <>
      <Drawer
        open={open}
        onClose={handleClose}
        size="xl"
        title={message?.subject || (isLoading ? 'Loading message...' : 'Message Viewer')}
        description={message ? `${message.from} · ${formatRelativeTime(message.date)}` : undefined}
        footer={
          message ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => {
                  onCreateRuleFromSender(message.fromEmail);
                  handleClose();
                }}
              >
                Create rule from this sender
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Archive className="h-4 w-4" />}
                  onClick={() => setPendingAction('archive')}
                >
                  Archive
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setPendingAction('trash')}
                >
                  Move to Trash
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-80 w-full rounded-[var(--radius-md)]" />
          </div>
        ) : error ? (
          <ErrorState title="Could not load email body" description={error} onRetry={onRetry} />
        ) : message ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium',
                  colorInfo.badgeClass,
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', colorInfo.dotClass)} />
                {message.accountEmail}
              </span>
              <Badge variant="neutral">
                Category: {message.category}
              </Badge>
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                Sandboxed HTML
              </Badge>
              {message.to && (
                <span className="ml-auto truncate text-[var(--text-muted)]">To: {message.to}</span>
              )}
            </div>

            {message.blockedRemoteImageCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[var(--status-warning)]">
                  {showRemoteImages ? (
                    <ImageIcon className="h-4 w-4 shrink-0" />
                  ) : (
                    <ImageOff className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {showRemoteImages
                      ? `Showing ${message.blockedRemoteImageCount} remote image(s).`
                      : `${message.blockedRemoteImageCount} remote image(s) blocked to protect privacy and prevent tracking pixels.`}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowRemoteImages((prev) => !prev)}
                >
                  {showRemoteImages
                    ? 'Block remote images'
                    : `Load remote images (${message.blockedRemoteImageCount})`}
                </Button>
              </div>
            )}

            {message.attachments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {message.attachments.map((att, idx) => (
                  <span
                    key={`${att.filename}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
                    <span className="max-w-[200px] truncate">{att.filename}</span>
                    <span className="text-[var(--text-muted)]">({formatBytes(att.size)})</span>
                  </span>
                ))}
              </div>
            )}

            <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-base)]">
              {htmlContent ? (
                <iframe
                  title={`Sanitized email preview: ${message.subject}`}
                  sandbox="allow-popups"
                  srcDoc={buildSandboxedEmailDocument(htmlContent, showRemoteImages)}
                  className="h-[460px] w-full border-0 bg-transparent"
                />
              ) : (
                <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap p-4 font-sans text-sm leading-relaxed text-[var(--text-secondary)]">
                  {message.textBody || message.snippet}
                </pre>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={handleConfirmAction}
        isLoading={isActing}
        title={pendingAction === 'trash' ? 'Move message to Trash?' : 'Archive message?'}
        description={
          pendingAction === 'trash'
            ? `Move "${message?.subject || 'this email'}" to Gmail Trash? You can restore it from Trash within 30 days.`
            : `Remove "${message?.subject || 'this email'}" from Inbox (archive)? It will remain searchable in All Mail.`
        }
        confirmLabel={pendingAction === 'trash' ? 'Move to Trash' : 'Archive'}
        variant={pendingAction === 'trash' ? 'danger' : 'primary'}
      />
    </>
  );
}
