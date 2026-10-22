'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Ban,
  BookPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Flag,
  MessageSquarePlus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { formatShortDate } from '@/lib/utils';
import { useApi } from '@/hooks';
import {
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  ErrorState,
  FormField,
  Skeleton,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import { ChatRichBlocks } from '@/components/public/chatbot/chat-rich-blocks';
import { ChatConvertQueryModal } from '@/components/admin/chats/chat-convert-query-modal';
import { ChatFaqDraftModal } from '@/components/admin/chats/chat-faq-draft-modal';
import type { AdminChatDetailResponse, AdminChatMessageDetail } from '@/types/chatbot';

export interface ChatTranscriptDrawerProps {
  conversationId: string | null;
  onClose: () => void;
  onMutated: () => void;
}

export function ChatTranscriptDrawer({
  conversationId,
  onClose,
  onMutated,
}: ChatTranscriptDrawerProps) {
  const { toast } = useToast();
  const { data, error, isLoading, mutate } = useApi<AdminChatDetailResponse>(
    conversationId ? API_ROUTES.ADMIN_CHAT_ITEM(conversationId) : null,
  );

  const [tags, setTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmBlockTarget, setConfirmBlockTarget] = useState<'visitorId' | 'ipHash' | null>(null);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [faqModalState, setFaqModalState] = useState<{
    open: boolean;
    question: string;
    wrongAnswer?: string;
  }>({ open: false, question: '' });
  const [expandedDebugIds, setExpandedDebugIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!data?.conversation) return;
    setTags(data.conversation.tags);
    setNotes(data.conversation.notes);
  }, [data?.conversation]);

  const conv = data?.conversation;
  const messages = data?.messages ?? [];

  const findPrecedingUserQuestion = (idx: number): string => {
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'user') return messages[i].content;
    }
    return conv?.firstQuestionSnippet || '';
  };

  const handleSaveMeta = async (patch?: Partial<{ flagged: boolean; reviewed: boolean }>) => {
    if (!conversationId) return;
    setSavingMeta(true);
    try {
      await apiClient.patch(API_ROUTES.ADMIN_CHAT_ITEM(conversationId), {
        tags,
        notes,
        ...patch,
      });
      toast({ title: 'Conversation updated', variant: 'success' });
      await mutate();
      onMutated();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingMeta(false);
    }
  };

  const handleGenerateSummary = async () => {
    if (!conversationId) return;
    setSummarizing(true);
    try {
      await apiClient.post(API_ROUTES.ADMIN_CHAT_SUMMARY(conversationId), {});
      toast({ title: 'AI summary updated', variant: 'success' });
      await mutate();
      onMutated();
    } catch (err) {
      toast({
        title: 'Unable to generate summary',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSummarizing(false);
    }
  };

  const handleDelete = async () => {
    if (!conversationId) return;
    setDeleting(true);
    try {
      await apiClient.delete(API_ROUTES.ADMIN_CHAT_ITEM(conversationId));
      toast({ title: 'Conversation deleted', variant: 'success' });
      setConfirmDeleteOpen(false);
      onMutated();
      onClose();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleBlock = async () => {
    if (!conv || !confirmBlockTarget) return;
    setBlocking(true);
    try {
      const value = confirmBlockTarget === 'visitorId' ? conv.visitorId : conv.ipHash;
      await apiClient.post(API_ROUTES.ADMIN_CHATS_BLOCKED, {
        type: confirmBlockTarget,
        value,
        reason: `Blocked from transcript ${conv.id}`,
      });
      toast({ title: `Blocked by ${confirmBlockTarget}`, variant: 'success' });
      setConfirmBlockTarget(null);
      await mutate();
      onMutated();
    } catch (err) {
      toast({
        title: 'Block failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBlocking(false);
    }
  };

  const handleMarkWrong = async (msg: AdminChatMessageDetail, idx: number) => {
    if (!conv) return;
    try {
      await apiClient.post(API_ROUTES.ADMIN_CHATS_IMPROVEMENTS, {
        conversationId: conv.id,
        messageId: msg.id,
        visitorQuestion: findPrecedingUserQuestion(idx) || 'Visitor question',
        wrongAnswer: msg.content || '(empty)',
        suggestedAnswer: '',
        notes: 'Flagged from transcript review',
      });
      toast({ title: 'Added to Improvements queue', variant: 'success' });
      onMutated();
    } catch (err) {
      toast({
        title: 'Unable to log improvement',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const buildPlainTranscript = (): string => {
    if (!conv) return '';
    const header = [
      `Conversation: ${conv.visitorLabel} (${conv.countryCode} · ${conv.device})`,
      `Page: ${conv.pageUrl} | Started: ${conv.startedAt}`,
      conv.summary ? `Summary: ${conv.summary}` : '',
      '---',
    ]
      .filter(Boolean)
      .join('\n');
    const body = messages
      .map(
        (m) =>
          `[${m.createdAt.slice(0, 19).replace('T', ' ')}] ${m.role.toUpperCase()}: ${m.content}`,
      )
      .join('\n\n');
    return `${header}\n\n${body}`;
  };

  const handleCopyTranscript = async () => {
    await navigator.clipboard.writeText(buildPlainTranscript());
    toast({ title: 'Transcript copied to clipboard', variant: 'success' });
  };

  const handleDownloadTxt = () => {
    if (!conv) return;
    const blob = new Blob([buildPlainTranscript()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-transcript-${conv.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Drawer
        open={Boolean(conversationId)}
        onClose={onClose}
        size="xl"
        title={conv ? `${conv.visitorLabel} · Transcript` : 'Conversation Transcript'}
        description={
          conv
            ? `${conv.countryCode} · ${conv.device} · ${conv.pageUrl} · IP hash ${conv.ipHashPrefix}`
            : undefined
        }
      >
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error || !conv ? (
          <ErrorState
            title="Unable to load transcript"
            description={error?.message ?? 'Conversation not found.'}
            onRetry={() => void mutate()}
          />
        ) : (
          <div className="space-y-5">
            {/* Action toolbar */}
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <Button
                size="sm"
                variant="secondary"
                isLoading={summarizing}
                onClick={() => void handleGenerateSummary()}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              >
                {conv.summary ? 'Refresh summary' : 'AI summary'}
              </Button>
              <Button
                size="sm"
                variant={conv.flagged ? 'danger' : 'secondary'}
                disabled={savingMeta}
                onClick={() => void handleSaveMeta({ flagged: !conv.flagged })}
                leftIcon={<Flag className="h-3.5 w-3.5" />}
              >
                {conv.flagged ? 'Unflag' : 'Flag'}
              </Button>
              <Button
                size="sm"
                variant={conv.reviewed ? 'primary' : 'secondary'}
                disabled={savingMeta}
                onClick={() => void handleSaveMeta({ reviewed: !conv.reviewed })}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                {conv.reviewed ? 'Reviewed' : 'Mark reviewed'}
              </Button>

              {conv.queryId ? (
                <Link
                  href={`${ADMIN_ROUTES.QUERIES}?open=${encodeURIComponent(conv.queryId)}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent-solid)] hover:opacity-90"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open linked Query
                </Link>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setConvertModalOpen(true)}
                  leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                >
                  Convert to Query
                </Button>
              )}

              <Button
                size="sm"
                variant="ghost"
                onClick={() => void handleCopyTranscript()}
                leftIcon={<Copy className="h-3.5 w-3.5" />}
              >
                Copy
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleDownloadTxt}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                TXT
              </Button>
              <a
                href={API_ROUTES.ADMIN_CHAT_PDF(conv.id)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </a>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmBlockTarget('visitorId')}
                leftIcon={<Ban className="h-3.5 w-3.5" />}
              >
                Block visitor
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmBlockTarget('ipHash')}
                leftIcon={<Ban className="h-3.5 w-3.5" />}
              >
                Block IP hash
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setConfirmDeleteOpen(true)}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Delete
              </Button>
            </div>

            {/* AI Summary box */}
            {conv.summary ? (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)]/50 p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-solid)]">
                  AI Summary
                </div>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-primary)]">
                  {conv.summary}
                </p>
              </div>
            ) : null}

            {/* Metadata + Tags & Notes */}
            <div className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4 sm:grid-cols-2">
              <FormField label="Tags">
                <TagInput value={tags} onChange={setTags} disabled={savingMeta} />
              </FormField>
              <FormField label="Private Admin Notes">
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={savingMeta}
                  placeholder="Internal notes (never shown to visitors)..."
                />
              </FormField>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  {conv.isVisitorBlocked ? <Badge variant="danger">Visitor blocked</Badge> : null}
                  <span>Started {formatShortDate(conv.startedAt)}</span>
                  <span>·</span>
                  <span>Retention expires {formatShortDate(conv.expiresAt)}</span>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={savingMeta}
                  onClick={() => void handleSaveMeta()}
                >
                  Save tags &amp; notes
                </Button>
              </div>
            </div>

            {/* Bubble transcript */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Conversation Messages ({messages.length})
              </h3>

              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const debugOpen = Boolean(expandedDebugIds[msg.id]);
                const hasDebug = msg.toolCalls.length > 0 || msg.sourcesUsed.length > 0;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`w-full max-w-[92%] rounded-[var(--radius-lg)] border p-3.5 ${
                        isUser
                          ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]/55 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-semibold uppercase tracking-wide">
                          {isUser ? 'Visitor' : 'Assistant'}
                        </span>
                        <span className="tabular-nums">{formatShortDate(msg.createdAt)}</span>
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-relaxed break-words">
                        {msg.content}
                      </p>

                      {msg.blocks.length > 0 ? (
                        <div className="mt-3">
                          <ChatRichBlocks
                            blocks={msg.blocks}
                            disabled
                            onButtonEvent={async () => undefined}
                            onSendPrompt={async () => undefined}
                            onResumeClicked={() => undefined}
                          />
                        </div>
                      ) : null}

                      {/* Assistant telemetry & actions */}
                      {!isUser ? (
                        <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                            {msg.provider ? <span>Provider: {msg.provider}</span> : null}
                            {msg.model ? <span>Model: {msg.model}</span> : null}
                            {msg.latencyMs ? <span>{msg.latencyMs}ms</span> : null}
                            {msg.tokensIn || msg.tokensOut ? (
                              <span>
                                Tokens: {msg.tokensIn ?? 0} in / {msg.tokensOut ?? 0} out
                              </span>
                            ) : null}
                            {msg.feedback === 'up' ? (
                              <span className="inline-flex items-center gap-1 text-[var(--status-success)]">
                                <ThumbsUp className="h-3 w-3" /> Helpful
                              </span>
                            ) : null}
                            {msg.feedback === 'down' ? (
                              <span className="inline-flex items-center gap-1 text-[var(--status-danger)]">
                                <ThumbsDown className="h-3 w-3" /> Not helpful
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setFaqModalState({
                                  open: true,
                                  question: findPrecedingUserQuestion(idx),
                                  wrongAnswer: msg.content,
                                })
                              }
                              leftIcon={<BookPlus className="h-3.5 w-3.5" />}
                            >
                              Add to knowledge
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleMarkWrong(msg, idx)}
                              leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
                            >
                              Mark answer wrong
                            </Button>
                            {hasDebug ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDebugIds((prev) => ({
                                    ...prev,
                                    [msg.id]: !prev[msg.id],
                                  }))
                                }
                                className="inline-flex min-h-8 items-center gap-1 rounded px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                {debugOpen ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  Sources ({msg.sourcesUsed.length}) &amp; Tools (
                                  {msg.toolCalls.length})
                                </span>
                              </button>
                            ) : null}
                          </div>

                          {debugOpen && hasDebug ? (
                            <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
                              {msg.toolCalls.length > 0 ? (
                                <div>
                                  <div className="font-semibold text-[var(--text-secondary)]">
                                    Tool Calls
                                  </div>
                                  <ul className="mt-1 space-y-1 font-mono text-[11px] text-[var(--text-muted)]">
                                    {msg.toolCalls.map((t) => (
                                      <li key={t.id}>
                                        {t.name}({JSON.stringify(t.args)}) →{' '}
                                        {t.ok ? 'ok' : 'refused'}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                              {msg.sourcesUsed.length > 0 ? (
                                <div>
                                  <div className="font-semibold text-[var(--text-secondary)]">
                                    Sources Used
                                  </div>
                                  <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--text-muted)]">
                                    {msg.sourcesUsed.map((s) => (
                                      <li key={`${s.section}-${s.id}`}>
                                        [{s.section}] {s.title}
                                        {typeof s.score === 'number' ? ` (score ${s.score})` : ''}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
        isLoading={deleting}
        title="Delete this conversation?"
        description="This permanently deletes the conversation and all of its messages. An audit log entry will be recorded."
        confirmLabel="Delete conversation"
      />

      <ConfirmDialog
        open={Boolean(confirmBlockTarget)}
        onClose={() => setConfirmBlockTarget(null)}
        onConfirm={() => void handleBlock()}
        isLoading={blocking}
        title={
          confirmBlockTarget === 'ipHash'
            ? 'Block visitor IP hash?'
            : 'Block this visitor ID?'
        }
        description="Blocked visitors will no longer be able to open or send messages in the portfolio chatbot. You can unblock them anytime in Settings → Privacy."
        confirmLabel="Block visitor"
      />

      {conv ? (
        <ChatConvertQueryModal
          open={convertModalOpen}
          onClose={() => setConvertModalOpen(false)}
          conversationId={conv.id}
          defaultMessage={conv.summary || conv.firstQuestionSnippet || ''}
          onConverted={() => {
            void mutate();
            onMutated();
          }}
        />
      ) : null}

      <ChatFaqDraftModal
        open={faqModalState.open}
        onClose={() => setFaqModalState({ open: false, question: '' })}
        initialQuestion={faqModalState.question}
        wrongAnswer={faqModalState.wrongAnswer}
        onSaved={onMutated}
      />
    </>
  );
}
