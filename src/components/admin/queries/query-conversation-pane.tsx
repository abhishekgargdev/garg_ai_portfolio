'use client';

import { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  Paperclip,
  Phone,
  RefreshCw,
  Save,
  ShieldAlert,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ContactQueryStatusValue } from '@/constants/contact';
import { Button, Select, TagInput, Textarea } from '@/components/ui';
import { QueryReplyComposer } from '@/components/admin/queries/query-reply-composer';
import { cn, formatBytes } from '@/lib/utils';
import type {
  QueryPatchInput,
  QueryRecord,
  QueryReplyResponseData,
  ReplyTemplateRecord,
} from '@/types/queries';

export interface QueryConversationPaneProps {
  query: QueryRecord | null;
  templates: ReplyTemplateRecord[];
  isUpdating: boolean;
  retryingReplyId: string | null;
  onBackMobile: () => void;
  onPatch: (id: string, patch: QueryPatchInput) => Promise<void>;
  onDeleteRequest: (query: QueryRecord) => void;
  onReplySent: (result: QueryReplyResponseData) => void;
  onRetryReply: (queryId: string, replyId: string) => void;
  onOpenTemplates: () => void;
  className?: string;
}

const STATUS_OPTIONS: Array<{ value: ContactQueryStatusValue; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'open', label: 'Open' },
  { value: 'replied', label: 'Replied' },
  { value: 'spam', label: 'Spam' },
  { value: 'archived', label: 'Archived' },
];

const TAG_SUGGESTIONS = [
  'priority',
  'staff-role',
  'advisory',
  'speaking',
  'follow-up',
  'ai-platform',
];

export function QueryConversationPane({
  query,
  templates,
  isUpdating,
  retryingReplyId,
  onBackMobile,
  onPatch,
  onDeleteRequest,
  onReplySent,
  onRetryReply,
  onOpenTemplates,
  className,
}: QueryConversationPaneProps) {
  const [notesDraft, setNotesDraft] = useState(query?.notes ?? '');
  const [notesDirty, setNotesDirty] = useState(false);

  useEffect(() => {
    setNotesDraft(query?.notes ?? '');
    setNotesDirty(false);
  }, [query?.id, query?.notes]);

  if (!query) {
    return (
      <section
        aria-label="Conversation view"
        className={cn(
          'flex flex-col items-center justify-center bg-[var(--bg-surface)] p-8 text-center',
          className,
        )}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
          <Mail className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Select an inquiry to inspect
        </h2>
        <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
          Review sender context, internal notes, reply history, or draft a response with templates
          and AI assistance.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={`Conversation with ${query.name}`}
      className={cn('flex min-w-0 flex-col bg-[var(--bg-surface)]', className)}
    >
      {/* Sticky mobile back bar + action header */}
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-sm sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBackMobile}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            className="lg:hidden"
          >
            Inbox
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {query.subject}
            </h2>
            <p className="truncate text-xs text-[var(--text-muted)]">
              {query.name} · {query.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            aria-label="Query status"
            value={query.status === 'read' ? 'open' : query.status}
            disabled={isUpdating}
            onChange={(e) =>
              void onPatch(query.id, {
                status: e.target.value as ContactQueryStatusValue,
              })
            }
            className="min-h-9 w-28 py-1 text-xs"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => void onPatch(query.id, { starred: !query.starred })}
            aria-label={query.starred ? 'Unstar query' : 'Star query'}
            title={query.starred ? 'Unstar' : 'Star'}
          >
            <Star
              className={cn(
                'h-4 w-4',
                query.starred && 'fill-[var(--status-warning)] text-[var(--status-warning)]',
              )}
            />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => void onPatch(query.id, { status: 'archived' })}
            aria-label="Archive query"
            title="Archive"
          >
            <Archive className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => void onPatch(query.id, { status: 'spam' })}
            aria-label="Mark as spam"
            title="Mark as spam"
          >
            <ShieldAlert className="h-4 w-4" />
          </Button>

          <Button
            variant={query.blocked ? 'danger' : 'ghost'}
            size="sm"
            disabled={isUpdating}
            onClick={() => void onPatch(query.id, { blocked: !query.blocked })}
            aria-label={query.blocked ? 'Unblock sender email' : 'Block sender email'}
            title={query.blocked ? 'Unblock sender' : 'Block sender email'}
          >
            <Ban className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => onDeleteRequest(query)}
            aria-label="Delete query"
            title="Delete query"
          >
            <Trash2 className="h-4 w-4 text-[var(--status-danger)]" />
          </Button>
        </div>
      </header>

      {/* Scrollable conversation body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
        {/* Sender metadata row (unboxed, clean hairline divider) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[var(--border-subtle)] pb-4 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <a
              href={`mailto:${query.email}`}
              className="hover:text-[var(--accent-teal)] hover:underline"
            >
              {query.email}
            </a>
          </span>
          {query.phone && (
            <span className="inline-flex items-center gap-1.5 tabular-numerals">
              <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {query.phone}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            Source:{' '}
            {query.source === 'chatbot'
              ? 'Portfolio Chatbot'
              : query.source === 'contact-page'
                ? '/contact'
                : 'Home page'}
          </span>
          <span className="text-[var(--text-muted)] tabular-numerals">
            Received {new Date(query.createdAt).toLocaleString()}
          </span>
          {query.spamScore > 0 && (
            <span
              className={cn(
                'tabular-numerals',
                query.spamScore >= 60
                  ? 'font-medium text-[var(--status-danger)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              Spam score {query.spamScore}/100
            </span>
          )}
          {query.blocked && (
            <span className="font-semibold text-[var(--status-danger)]">
              Sender email blocked
            </span>
          )}
        </div>

        {/* Original visitor message */}
        <article className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
            Original Message
          </div>
          <div className="whitespace-pre-wrap break-words rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-4 text-sm leading-relaxed text-[var(--text-primary)]">
            {query.message}
          </div>
        </article>

        {/* Tags and internal notes */}
        <div className="grid gap-4 border-y border-[var(--border-subtle)] py-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
              Tags
            </span>
            <TagInput
              value={query.tags}
              suggestions={TAG_SUGGESTIONS}
              disabled={isUpdating}
              onChange={(nextTags) => void onPatch(query.id, { tags: nextTags })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="query-internal-notes"
                className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]"
              >
                Internal Notes
              </label>
              {notesDirty && (
                <Button
                  variant="secondary"
                  size="xs"
                  isLoading={isUpdating}
                  onClick={async () => {
                    await onPatch(query.id, { notes: notesDraft });
                    setNotesDirty(false);
                  }}
                  leftIcon={<Save className="h-3 w-3" />}
                >
                  Save note
                </Button>
              )}
            </div>
            <Textarea
              id="query-internal-notes"
              rows={3}
              value={notesDraft}
              onChange={(e) => {
                setNotesDraft(e.target.value);
                setNotesDirty(true);
              }}
              placeholder="Private context, compensation constraints, or follow-up reminders..."
              className="text-xs"
            />
          </div>
        </div>

        {/* Sent / Scheduled / Failed replies thread */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
              Reply Thread ({query.replies.length})
            </h3>
          </div>

          {query.replies.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No replies sent yet. Use the composer below or generate an AI draft.
            </p>
          ) : (
            <div className="space-y-3">
              {query.replies.map((reply) => (
                <div
                  key={reply.id}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--text-primary)]">{reply.subject}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-numerals">
                        {reply.status === 'scheduled' && reply.scheduledFor
                          ? `Scheduled for ${new Date(reply.scheduledFor).toLocaleString()}`
                          : reply.sentAt
                            ? `Sent ${new Date(reply.sentAt).toLocaleString()}`
                            : `Attempted ${new Date(reply.createdAt).toLocaleString()}`}
                        {reply.cc.length > 0 && ` · CC: ${reply.cc.join(', ')}`}
                        {reply.bcc.length > 0 && ` · BCC: ${reply.bcc.join(', ')}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {reply.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-success)]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Sent
                        </span>
                      )}
                      {reply.status === 'scheduled' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-info)]">
                          <Clock className="h-3.5 w-3.5" />
                          Scheduled
                        </span>
                      )}
                      {reply.status === 'failed' && (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-danger)]">
                            <XCircle className="h-3.5 w-3.5" />
                            Failed
                          </span>
                          <Button
                            variant="secondary"
                            size="xs"
                            isLoading={retryingReplyId === reply.id}
                            onClick={() => onRetryReply(query.id, reply.id)}
                            leftIcon={<RefreshCw className="h-3 w-3" />}
                          >
                            Retry
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {reply.error && (
                    <p className="mt-2 text-xs text-[var(--status-danger)]">
                      Delivery error: {reply.error}
                    </p>
                  )}

                  <div className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">
                    {reply.body}
                  </div>

                  {reply.attachments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--text-muted)]">
                      {reply.attachments.map((att, idx) => (
                        <span
                          key={`${att.filename}-${idx}`}
                          className="inline-flex items-center gap-1"
                        >
                          <Paperclip className="h-3 w-3" />
                          {att.url ? (
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--accent-sky)] hover:underline"
                            >
                              {att.filename}
                            </a>
                          ) : (
                            <span>{att.filename}</span>
                          )}
                          <span className="tabular-numerals">({formatBytes(att.sizeBytes)})</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {reply.messageId && (
                    <p className="mt-2 truncate text-[11px] text-[var(--text-muted)]">
                      Message-ID: {reply.messageId}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Keyed by query.id so switching queries resets composer draft cleanly */}
      <QueryReplyComposer
        key={query.id}
        query={query}
        templates={templates}
        onReplySent={onReplySent}
        onOpenTemplates={onOpenTemplates}
      />
    </section>
  );
}
