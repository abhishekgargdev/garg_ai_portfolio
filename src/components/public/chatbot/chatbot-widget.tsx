'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Clock, MessageCircle, WifiOff, X } from 'lucide-react';
import {
  CHAT_PANEL_HEIGHT_STORAGE_KEY,
  CHAT_TOOLTIP_DISMISSED_STORAGE_KEY,
} from '@/constants/chatbot';
import { NAV_EVENTS } from '@/constants/navigation';
import { ErrorState, useToast } from '@/components/ui';
import { ChatHeader } from '@/components/public/chatbot/chat-header';
import { ChatInputBar } from '@/components/public/chatbot/chat-input-bar';
import { ChatMessageList } from '@/components/public/chatbot/chat-message-list';
import { ChatSkeleton } from '@/components/public/chatbot/chat-skeleton';
import { useChatbot } from '@/hooks/use-chatbot';

const MIN_DESKTOP_HEIGHT = 440;
const MAX_DESKTOP_HEIGHT = 760;
const DEFAULT_DESKTOP_HEIGHT = 600;

function matchesAllowedPages(pathname: string, showOnPages: string[]): boolean {
  if (!showOnPages || showOnPages.length === 0) return true;
  if (showOnPages.includes('*')) return true;
  return showOnPages.some((allowed) => {
    if (allowed === '/') return pathname === '/';
    return pathname === allowed || pathname.startsWith(`${allowed}/`);
  });
}

export function ChatbotWidget() {
  const pathname = usePathname() || '/';
  const prefersReducedMotion = useReducedMotion();
  const { toast } = useToast();
  const chat = useChatbot(pathname);

  const [isOpen, setIsOpen] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [hasUnreadDot, setHasUnreadDot] = useState(true);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [panelHeight, setPanelHeight] = useState(DEFAULT_DESKTOP_HEIGHT);

  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const dragStartRef = useRef<{ y: number; height: number } | null>(null);

  // Restore saved panel height
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = Number(window.localStorage.getItem(CHAT_PANEL_HEIGHT_STORAGE_KEY));
    if (!Number.isNaN(saved) && saved >= MIN_DESKTOP_HEIGHT && saved <= MAX_DESKTOP_HEIGHT) {
      setPanelHeight(saved);
    }
  }, []);

  // Show delayed dismissible tooltip once per browser
  useEffect(() => {
    if (!chat.settings?.enabled || isOpen) return;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(CHAT_TOOLTIP_DISMISSED_STORAGE_KEY) === '1') return;

    const delayMs = Math.max(0, (chat.settings.launcherDelaySeconds ?? 4) * 1000);
    const timer = window.setTimeout(() => {
      setShowTooltip(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [chat.settings?.enabled, chat.settings?.launcherDelaySeconds, isOpen]);

  const dismissTooltip = () => {
    setShowTooltip(false);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CHAT_TOOLTIP_DISMISSED_STORAGE_KEY, '1');
    }
  };

  const openWidget = useCallback(() => {
    setIsOpen(true);
    setHasUnreadDot(false);
    setShowTooltip(false);
    chat.trackChatEvent('chat_opened', { pathname });
  }, [chat, pathname]);

  const closeWidget = useCallback(() => {
    setIsOpen(false);
    setPrivacyOpen(false);
    window.setTimeout(() => launcherRef.current?.focus(), 60);
  }, []);

  // Allow Smart Island MegaMenu, MobileSheet, and CommandPalette to open the assistant
  useEffect(() => {
    const handleOpenEvent = () => openWidget();
    window.addEventListener(NAV_EVENTS.OPEN_CHATBOT, handleOpenEvent);
    return () => window.removeEventListener(NAV_EVENTS.OPEN_CHATBOT, handleOpenEvent);
  }, [openWidget]);

  // Escape closes + basic focus trap inside open panel
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeWidget();
        return;
      }
      if (ev.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeWidget]);

  // Desktop vertical resize drag handler
  const handleResizeStart = (ev: ReactPointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    dragStartRef.current = { y: ev.clientY, height: panelHeight };
    const handleMove = (moveEv: PointerEvent) => {
      if (!dragStartRef.current) return;
      const delta = dragStartRef.current.y - moveEv.clientY;
      const next = Math.min(
        MAX_DESKTOP_HEIGHT,
        Math.max(MIN_DESKTOP_HEIGHT, dragStartRef.current.height + delta),
      );
      setPanelHeight(next);
    };
    const handleUp = () => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(CHAT_PANEL_HEIGHT_STORAGE_KEY, String(panelHeight));
      }
      dragStartRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Do not render at all when chatbot is disabled in settings or excluded on this page
  if (chat.settings && !chat.settings.enabled) {
    return null;
  }
  if (chat.settings && !matchesAllowedPages(pathname, chat.settings.showOnPages)) {
    return null;
  }

  const lastAssistant = [...chat.messages].reverse().find((m) => m.role === 'assistant');
  const quickReplies = lastAssistant?.quickReplies ?? [];

  const handleClearChat = async () => {
    try {
      await chat.clearChat();
      toast({ title: 'Chat history cleared', variant: 'success' });
    } catch {
      toast({ title: 'Unable to clear chat history', variant: 'error' });
    }
  };

  return (
    <div className="fixed right-4 bottom-24 z-[70] sm:right-6 md:bottom-6">
      {/* Delayed dismissible tooltip */}
      <AnimatePresence>
        {showTooltip && !isOpen ? (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="mb-3 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--bg-elevated)]/95 px-3 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-elevated)] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={openWidget}
              className="text-left hover:text-[var(--accent-teal)]"
            >
              Ask me about Abhishek
            </button>
            <button
              type="button"
              onClick={dismissTooltip}
              aria-label="Dismiss chat prompt"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Open chat panel (Mobile: full-screen sheet; Desktop: 380px wide, resizable height) */}
      <AnimatePresence>
        {isOpen ? (
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={chat.settings?.botName ?? "Abhishek's Assistant"}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={
              typeof window !== 'undefined' && window.innerWidth >= 640
                ? { height: `${panelHeight}px` }
                : undefined
            }
            className="fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[var(--bg-canvas)]/95 backdrop-blur-xl sm:static sm:mb-3 sm:w-[380px] sm:rounded-[var(--radius-lg)] sm:border sm:border-[var(--border-strong)] sm:shadow-[var(--shadow-elevated)]"
          >
            {/* Desktop top resize handle */}
            <div
              onPointerDown={handleResizeStart}
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize chat height"
              className="hidden h-2 w-full cursor-ns-resize items-center justify-center bg-[var(--bg-surface)]/80 hover:bg-[var(--bg-elevated)] sm:flex"
            >
              <span className="h-0.5 w-8 rounded-full bg-[var(--border-strong)]" />
            </div>

            <ChatHeader
              botName={chat.settings?.botName ?? "Abhishek's Assistant"}
              avatar={chat.settings?.avatar}
              isOffline={chat.isOffline}
              hasMessages={chat.messages.length > 0}
              consentText={chat.settings?.consentText ?? ''}
              onMinimize={closeWidget}
              onRestartChat={() => void chat.initSession(true)}
              onClearChat={handleClearChat}
              onDownloadTranscript={chat.downloadTranscript}
              onTogglePrivacy={() => setPrivacyOpen((prev) => !prev)}
            />

            {/* Privacy notice drawer banner */}
            {privacyOpen ? (
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-start justify-between gap-2">
                  <p>
                    {chat.settings?.consentText ||
                      'Chats are stored to improve answers and may be read by Abhishek.'}{' '}
                    Only public portfolio records are used; you can delete your chat anytime via
                    &ldquo;Clear my chat&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen(false)}
                    aria-label="Close privacy info"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Offline banner */}
            {chat.isOffline ? (
              <div className="flex items-center gap-2 border-b border-[var(--status-warning)]/30 bg-[var(--status-warning)]/10 px-4 py-2 text-xs text-[var(--status-warning)]">
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>You&apos;re offline. We&apos;ll reconnect automatically when online.</span>
              </div>
            ) : null}

            {/* Rate limit countdown banner */}
            {chat.rateLimitCountdown > 0 ? (
              <div className="flex items-center gap-2 border-b border-[var(--status-warning)]/30 bg-[var(--status-warning)]/10 px-4 py-2 text-xs tabular-nums text-[var(--status-warning)]">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Rate limit active — retry available in {chat.rateLimitCountdown}s.</span>
              </div>
            ) : null}

            {/* Body states: loading skeleton, session error, or message list */}
            {chat.isLoadingSession ? (
              <ChatSkeleton />
            ) : chat.sessionError || !chat.settings ? (
              <div className="flex flex-1 items-center justify-center p-4">
                <ErrorState
                  title="Assistant unavailable"
                  description={chat.sessionError ?? 'Unable to load chat right now.'}
                  onRetry={() => void chat.initSession(false)}
                />
              </div>
            ) : (
              <>
                <ChatMessageList
                  settings={chat.settings}
                  messages={chat.messages}
                  isStreaming={chat.isStreaming}
                  activeToolLabel={chat.activeToolLabel}
                  conversationRating={chat.conversation?.rating ?? null}
                  onSelectSuggestion={chat.sendMessage}
                  onButtonEvent={chat.sendButtonEvent}
                  onFeedback={chat.toggleFeedback}
                  onRateConversation={chat.rateConversation}
                  onRetry={chat.retryLast}
                  onResumeClicked={() => chat.trackChatEvent('resume_clicked')}
                  onAfterNavigate={() => {
                    if (typeof window !== 'undefined' && window.innerWidth < 640) {
                      closeWidget();
                    }
                  }}
                />
                <ChatInputBar
                  maxChars={chat.settings.maxMessageChars}
                  disabled={chat.isOffline || chat.rateLimitCountdown > 0 || !chat.conversation}
                  isStreaming={chat.isStreaming}
                  quickReplies={quickReplies}
                  onSend={chat.sendMessage}
                  onAbort={chat.abortStream}
                />
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-1.5 text-[11px] text-[var(--text-muted)]">
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen((prev) => !prev)}
                    className="underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--accent-teal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)] rounded-sm"
                  >
                    Privacy notice
                  </button>
                  {chat.messages.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleClearChat()}
                      className="transition-colors hover:text-[var(--status-error)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)] rounded-sm"
                    >
                      Delete my chat
                    </button>
                  ) : (
                    <span>Public portfolio data only</span>
                  )}
                </div>
              </>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Floating launcher button */}
      <div className="flex justify-end">
        <button
          ref={launcherRef}
          type="button"
          onClick={() => (isOpen ? closeWidget() : openWidget())}
          aria-label={isOpen ? 'Close portfolio assistant' : 'Open portfolio assistant'}
          aria-expanded={isOpen}
          className="relative inline-flex h-14 w-14 items-center justify-center rounded-full accent-gradient-bg text-[#050a14] shadow-[var(--shadow-elevated)] transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
        >
          {!prefersReducedMotion && !isOpen ? (
            <span
              className="pointer-events-none absolute inset-0 -z-10 animate-ping rounded-full bg-[var(--accent-teal)]/25"
              aria-hidden="true"
            />
          ) : null}

          {isOpen ? (
            <X className="h-6 w-6" aria-hidden="true" />
          ) : (
            <MessageCircle className="h-6 w-6" aria-hidden="true" />
          )}

          {hasUnreadDot && !isOpen ? (
            <span
              className="absolute top-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent-sky)]"
              aria-hidden="true"
            />
          ) : null}
        </button>
      </div>
    </div>
  );
}
