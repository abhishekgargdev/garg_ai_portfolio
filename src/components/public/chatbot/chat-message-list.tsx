'use client';

import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import {
  ArrowDown,
  Bot,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { ChatRichBlocks } from '@/components/public/chatbot/chat-rich-blocks';
import type {
  ChatButtonEvent,
  ChatFeedbackValue,
  ChatMessageDto,
  PublicChatWidgetSettings,
} from '@/types/chatbot';

export interface ChatMessageListProps {
  settings: PublicChatWidgetSettings;
  messages: ChatMessageDto[];
  isStreaming: boolean;
  activeToolLabel: string | null;
  conversationRating: number | null;
  onSelectSuggestion: (q: string) => Promise<void>;
  onButtonEvent: (ev: ChatButtonEvent, optimisticUserText?: string) => Promise<void>;
  onFeedback: (messageId: string, next: ChatFeedbackValue | null) => Promise<void>;
  onRateConversation: (rating: number) => Promise<void>;
  onRetry: () => Promise<void>;
  onResumeClicked: () => void;
  onAfterNavigate?: () => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatMessageList({
  settings,
  messages,
  isStreaming,
  activeToolLabel,
  conversationRating,
  onSelectSuggestion,
  onButtonEvent,
  onFeedback,
  onRateConversation,
  onRetry,
  onResumeClicked,
  onAfterNavigate,
}: ChatMessageListProps) {
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [hasUnseenMessage, setHasUnseenMessage] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < 48;
    setUserScrolledUp(!atBottom);
    if (atBottom) {
      setHasUnseenMessage(false);
    }
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setUserScrolledUp(false);
    setHasUnseenMessage(false);
  };

  const lastMessageContent = messages[messages.length - 1]?.content ?? '';
  const lastMessageBlocksLen = messages[messages.length - 1]?.blocks?.length ?? 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!userScrolledUp) {
      el.scrollTop = el.scrollHeight;
    } else if (messages.length > 0) {
      setHasUnseenMessage(true);
    }
  }, [messages.length, lastMessageContent, lastMessageBlocksLen, activeToolLabel, userScrolledUp]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast({ title: 'Copied to clipboard', variant: 'success' });
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      toast({ title: 'Unable to copy message', variant: 'error' });
    }
  };

  const showRatingPrompt = messages.filter((m) => m.role === 'assistant').length >= 2 && !isStreaming;

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className="h-full space-y-4 overflow-y-auto px-4 py-4"
      >
        {/* Welcome block & consent line */}
        <div className="flex items-start gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-accent)] bg-[var(--bg-elevated)]">
            <Bot className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)]">
              <p>{settings.welcomeMessage}</p>
              {settings.requireConsent && settings.consentText ? (
                <p className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                  {settings.consentText}
                </p>
              ) : null}
            </div>

            {messages.length === 0 && settings.suggestedQuestions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" aria-label="Suggested questions">
                {settings.suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => void onSelectSuggestion(q)}
                    className="min-h-9 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {/* Conversation messages */}
        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isLast = idx === messages.length - 1;
          const isPending = isLast && isStreaming && !isUser;

          return (
            <div
              key={msg.id}
              className={`group flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser ? (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                  <Bot className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                </div>
              ) : null}

              <div className={`min-w-0 max-w-[85%] ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-[var(--radius-md)] px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                    isUser
                      ? 'accent-gradient-bg font-medium text-[#050a14]'
                      : msg.error
                        ? 'border border-[var(--status-error)]/40 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-[var(--text-primary)]'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      {msg.content ? (
                        <div className="prose prose-invert prose-xs max-w-none space-y-1.5 text-xs leading-relaxed [&_a]:text-[var(--accent-sky)] [&_a]:underline [&_code]:rounded [&_code]:bg-[var(--bg-canvas)] [&_code]:px-1 [&_code]:py-0.5 [&_li]:my-0.5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-4">
                          <Markdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeSanitize]}
                            components={{
                              a: ({ href, children }) => {
                                const safe =
                                  href &&
                                  (href.startsWith('https://') ||
                                    href.startsWith('http://') ||
                                    href.startsWith('/') ||
                                    href.startsWith('#'));
                                if (!safe) return <span>{children}</span>;
                                return (
                                  <a href={href} target="_blank" rel="noopener noreferrer">
                                    {children}
                                  </a>
                                );
                              },
                            }}
                          >
                            {msg.content}
                          </Markdown>
                        </div>
                      ) : isPending ? (
                        <div className="flex items-center gap-2 text-[var(--text-muted)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-teal)]" aria-hidden="true" />
                          <span>{activeToolLabel || 'Thinking...'}</span>
                        </div>
                      ) : null}

                      {isPending && msg.content && activeToolLabel ? (
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Loader2 className="h-3 w-3 animate-spin text-[var(--accent-teal)]" aria-hidden="true" />
                          <span>{activeToolLabel}</span>
                        </div>
                      ) : null}

                      {msg.blocks && msg.blocks.length > 0 ? (
                        <ChatRichBlocks
                          blocks={msg.blocks}
                          disabled={isStreaming}
                          onButtonEvent={onButtonEvent}
                          onSendPrompt={onSelectSuggestion}
                          onResumeClicked={onResumeClicked}
                          onAfterNavigate={onAfterNavigate}
                        />
                      ) : null}
                    </>
                  )}
                </div>

                {/* Hover timestamp + message utility actions */}
                <div
                  className={`mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <span className="opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                    {formatMessageTime(msg.createdAt)}
                  </span>

                  {!isUser && !isPending && msg.content ? (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        aria-label="Copy response"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-[var(--status-success)]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {!msg.id.startsWith('pending_') ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void onFeedback(msg.id, msg.feedback === 'up' ? null : 'up')
                            }
                            aria-label="Helpful response"
                            aria-pressed={msg.feedback === 'up'}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-elevated)] ${
                              msg.feedback === 'up'
                                ? 'text-[var(--accent-teal)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onFeedback(msg.id, msg.feedback === 'down' ? null : 'down')
                            }
                            aria-label="Unhelpful response"
                            aria-pressed={msg.feedback === 'down'}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-elevated)] ${
                              msg.feedback === 'down'
                                ? 'text-[var(--status-error)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}

                      {msg.error && isLast ? (
                        <button
                          type="button"
                          onClick={() => void onRetry()}
                          className="ml-1 inline-flex h-7 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}

        {/* Optional conversation star rating once visitor has had >= 2 exchanges */}
        {showRatingPrompt ? (
          <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3 py-2 text-[11px] text-[var(--text-muted)]">
            <span>{conversationRating ? 'Thanks for rating this chat' : 'Was this chat helpful?'}</span>
            <div className="flex items-center gap-0.5" role="group" aria-label="Rate conversation">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => void onRateConversation(star)}
                  aria-label={`Rate ${star} out of 5`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--bg-elevated)]"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      conversationRating && star <= conversationRating
                        ? 'fill-[var(--accent-teal)] text-[var(--accent-teal)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Scroll-to-latest pill when visitor scrolls up during streaming */}
      {hasUnseenMessage ? (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-3 left-1/2 z-10 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full accent-gradient-bg px-3 py-1.5 text-xs font-semibold text-[#050a14] shadow-[var(--shadow-elevated)]"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New message</span>
        </button>
      ) : null}
    </div>
  );
}
