'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { SseChatTransport } from '@/lib/chat/transport';
import type {
  ChatButtonEvent,
  ChatConversationDto,
  ChatFeedbackValue,
  ChatMessageBody,
  ChatMessageDto,
  ChatSessionResponse,
  ChatTransport,
  PublicChatWidgetSettings,
} from '@/types/chatbot';
import type { TrackEventType } from '@/constants/system';

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export interface UseChatbotResult {
  settings: PublicChatWidgetSettings | null;
  conversation: ChatConversationDto | null;
  messages: ChatMessageDto[];
  isLoadingSession: boolean;
  sessionError: string | null;
  isStreaming: boolean;
  activeToolLabel: string | null;
  isOffline: boolean;
  rateLimitCountdown: number;
  lastError: string | null;
  initSession: (forceNew?: boolean) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  sendButtonEvent: (event: ChatButtonEvent, optimisticUserText?: string) => Promise<void>;
  retryLast: () => Promise<void>;
  abortStream: () => void;
  toggleFeedback: (messageId: string, next: ChatFeedbackValue | null) => Promise<void>;
  rateConversation: (rating: number) => Promise<void>;
  clearChat: () => Promise<void>;
  downloadTranscript: () => void;
  trackChatEvent: (
    eventType: Extract<
      TrackEventType,
      'chat_opened' | 'message_sent' | 'query_sent_from_chat' | 'resume_clicked'
    >,
    meta?: Record<string, string | number | boolean>,
  ) => void;
}

export function useChatbot(pathname: string): UseChatbotResult {
  const [settings, setSettings] = useState<PublicChatWidgetSettings | null>(null);
  const [conversation, setConversation] = useState<ChatConversationDto | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [rateLimitCountdown, setRateLimitCountdown] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const transportRef = useRef<ChatTransport | null>(null);
  const activeAssistantTempIdRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<ChatMessageBody | null>(null);
  const sessionInitializedRef = useRef(false);

  const trackChatEvent = useCallback(
    (
      eventType: Extract<
        TrackEventType,
        'chat_opened' | 'message_sent' | 'query_sent_from_chat' | 'resume_clicked'
      >,
      meta: Record<string, string | number | boolean> = {},
    ) => {
      void http
        .post(API_ROUTES.PUBLIC_TRACK, {
          eventType,
          path: pathname || '/',
          referrer: typeof document !== 'undefined' ? document.referrer : '',
          deviceType: detectDeviceType(),
          meta,
        })
        .catch(() => undefined);
    },
    [pathname],
  );

  // Initialize transport once and subscribe to SSE lifecycle events
  useEffect(() => {
    const transport = new SseChatTransport();
    transportRef.current = transport;

    const offToken = transport.onToken((token) => {
      const tempId = activeAssistantTempIdRef.current;
      if (!tempId) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, content: `${m.content}${token}` } : m)),
      );
    });

    const offBlock = transport.onBlock((block) => {
      const tempId = activeAssistantTempIdRef.current;
      if (!tempId) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, blocks: [...m.blocks, block] } : m)),
      );
    });

    const offToolStart = transport.onToolStart?.((payload) => {
      setActiveToolLabel(payload.label || 'Checking portfolio...');
    });

    const offToolEnd = transport.onToolEnd?.(() => {
      setActiveToolLabel(null);
    });

    const offDone = transport.onDone?.((payload) => {
      const tempId = activeAssistantTempIdRef.current;
      setIsStreaming(false);
      setActiveToolLabel(null);
      setLastError(null);
      if (tempId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...m,
                  id: payload.messageId,
                  quickReplies: payload.quickReplies ?? [],
                }
              : m,
          ),
        );
      }
      if (payload.queryId) {
        setConversation((prev) => (prev ? { ...prev, queryId: payload.queryId ?? null } : prev));
        trackChatEvent('query_sent_from_chat', { queryId: payload.queryId });
      }
      activeAssistantTempIdRef.current = null;
    });

    const offError = transport.onError?.((payload) => {
      const tempId = activeAssistantTempIdRef.current;
      setIsStreaming(false);
      setActiveToolLabel(null);
      setLastError(payload.message);
      if (typeof payload.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0) {
        setRateLimitCountdown(payload.retryAfterSeconds);
      }
      if (tempId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...m,
                  content: m.content || payload.message,
                  error: payload.message,
                }
              : m,
          ),
        );
      }
      activeAssistantTempIdRef.current = null;
    });

    return () => {
      offToken();
      offBlock();
      offToolStart?.();
      offToolEnd?.();
      offDone?.();
      offError?.();
      transport.abort();
    };
  }, [trackChatEvent]);

  // Countdown timer when rate-limited
  useEffect(() => {
    if (rateLimitCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRateLimitCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitCountdown]);

  const initSession = useCallback(
    async (forceNew = false) => {
      setIsLoadingSession(true);
      setSessionError(null);
      try {
        const res = await http.post<ChatSessionResponse>(API_ROUTES.PUBLIC_CHAT_SESSION, {
          pageUrl: pathname || '/',
          referrer: typeof document !== 'undefined' ? document.referrer : '',
          device: detectDeviceType(),
          forceNew,
        });

        const payload = res.data;
        setSettings(payload.settings);
        setConversation(payload.conversation);

        if (!payload.enabled || !payload.conversation) {
          setMessages([]);
          return;
        }

        if (payload.resumed && !forceNew) {
          const histRes = await http.get<{
            conversation: ChatConversationDto;
            messages: ChatMessageDto[];
          }>(API_ROUTES.PUBLIC_CHAT_HISTORY(payload.conversation.id));
          setConversation(histRes.data.conversation);
          setMessages(histRes.data.messages);
        } else {
          setMessages([]);
        }
      } catch (err) {
        setSessionError(
          err instanceof Error ? err.message : 'Unable to connect to the assistant right now.',
        );
      } finally {
        setIsLoadingSession(false);
      }
    },
    [pathname],
  );

  useEffect(() => {
    if (sessionInitializedRef.current) return;
    sessionInitializedRef.current = true;
    void initSession(false);
  }, [initSession]);

  // Online/offline detection with automatic reconnect on recovery
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!window.navigator.onLine);

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      void initSession(false);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [initSession]);

  const executeStreamPayload = useCallback(
    async (payload: ChatMessageBody, optimisticUserText?: string) => {
      if (!transportRef.current || isStreaming) return;
      if (typeof window !== 'undefined' && !window.navigator.onLine) {
        setIsOffline(true);
        setLastError('You appear to be offline. Reconnect to continue chatting.');
        return;
      }

      setLastError(null);
      setIsStreaming(true);
      lastPayloadRef.current = payload;

      const nowIso = new Date().toISOString();
      const tempAssistantId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      activeAssistantTempIdRef.current = tempAssistantId;

      setMessages((prev) => {
        const next = [...prev];
        if (optimisticUserText) {
          next.push({
            id: `user_${Date.now()}`,
            conversationId: payload.conversationId,
            role: 'user',
            content: optimisticUserText,
            blocks: [],
            toolCalls: [],
            sourcesUsed: [],
            quickReplies: [],
            feedback: null,
            error: null,
            createdAt: nowIso,
          });
        }
        next.push({
          id: tempAssistantId,
          conversationId: payload.conversationId,
          role: 'assistant',
          content: '',
          blocks: [],
          toolCalls: [],
          sourcesUsed: [],
          quickReplies: [],
          feedback: null,
          error: null,
          createdAt: nowIso,
        });
        return next;
      });

      await transportRef.current.send(payload);
    },
    [isStreaming],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || !conversation) return;
      trackChatEvent('message_sent', { length: clean.length });
      await executeStreamPayload(
        {
          conversationId: conversation.id,
          message: clean,
          consentAccepted: true,
        },
        clean,
      );
    },
    [conversation, executeStreamPayload, trackChatEvent],
  );

  const sendButtonEvent = useCallback(
    async (event: ChatButtonEvent, optimisticUserText?: string) => {
      if (!conversation) return;
      await executeStreamPayload(
        {
          conversationId: conversation.id,
          event,
          consentAccepted: true,
        },
        optimisticUserText,
      );
    },
    [conversation, executeStreamPayload],
  );

  const retryLast = useCallback(async () => {
    if (!lastPayloadRef.current || isStreaming) return;
    // Remove the trailing failed assistant bubble before replaying
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'assistant' && last.error) {
        return prev.slice(0, -1);
      }
      return prev;
    });
    await executeStreamPayload(lastPayloadRef.current);
  }, [executeStreamPayload, isStreaming]);

  const abortStream = useCallback(() => {
    transportRef.current?.abort();
    setIsStreaming(false);
    setActiveToolLabel(null);
    activeAssistantTempIdRef.current = null;
  }, []);

  const toggleFeedback = useCallback(
    async (messageId: string, next: ChatFeedbackValue | null) => {
      let previous: ChatFeedbackValue | null = null;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === messageId) {
            previous = m.feedback;
            return { ...m, feedback: next };
          }
          return m;
        }),
      );

      try {
        await http.post(API_ROUTES.PUBLIC_CHAT_FEEDBACK, {
          messageId,
          feedback: next,
        });
      } catch {
        // Rollback optimistic update on failure
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, feedback: previous } : m)),
        );
      }
    },
    [],
  );

  const rateConversation = useCallback(
    async (rating: number) => {
      if (!conversation) return;
      const prevRating = conversation.rating;
      setConversation({ ...conversation, rating });
      try {
        await http.post(API_ROUTES.PUBLIC_CHAT_RATE, {
          conversationId: conversation.id,
          rating,
        });
      } catch {
        setConversation((c) => (c ? { ...c, rating: prevRating } : c));
      }
    },
    [conversation],
  );

  const clearChat = useCallback(async () => {
    transportRef.current?.abort();
    setIsStreaming(false);
    setActiveToolLabel(null);
    await http.delete(API_ROUTES.PUBLIC_CHAT_CONVERSATION, {
      conversationId: conversation?.id,
    });
    setMessages([]);
    await initSession(true);
  }, [conversation?.id, initSession]);

  const downloadTranscript = useCallback(() => {
    if (typeof window === 'undefined' || messages.length === 0) return;
    const header = `Abhishek Garg Portfolio Chat Transcript\nExported: ${new Date().toISOString()}\n${'='.repeat(48)}\n\n`;
    const body = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => `[${m.createdAt}] ${m.role === 'user' ? 'You' : settings?.botName ?? 'Assistant'}:\n${m.content}`)
      .join('\n\n');
    const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `abhishek-chat-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [messages, settings?.botName]);

  return {
    settings,
    conversation,
    messages,
    isLoadingSession,
    sessionError,
    isStreaming,
    activeToolLabel,
    isOffline,
    rateLimitCountdown,
    lastError,
    initSession,
    sendMessage,
    sendButtonEvent,
    retryLast,
    abortStream,
    toggleFeedback,
    rateConversation,
    clearChat,
    downloadTranscript,
    trackChatEvent,
  };
}
