'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Loader2, Send, Square } from 'lucide-react';

export interface ChatInputBarProps {
  maxChars: number;
  disabled: boolean;
  isStreaming: boolean;
  quickReplies: string[];
  onSend: (text: string) => Promise<void>;
  onAbort: () => void;
}

export function ChatInputBar({
  maxChars,
  disabled,
  isStreaming,
  quickReplies,
  onSend,
  onAbort,
}: ChatInputBarProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [value]);

  const remaining = maxChars - value.length;
  const nearLimit = value.length >= Math.floor(maxChars * 0.75);
  const overLimit = value.length > maxChars;
  const canSend = !disabled && !isStreaming && value.trim().length > 0 && !overLimit;

  const submit = async () => {
    if (!canSend) return;
    const text = value.trim();
    setValue('');
    await onSend(text);
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      void submit();
    }
  };

  return (
    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      {quickReplies.length > 0 && !isStreaming ? (
        <div
          className="mb-2 flex flex-wrap gap-1.5"
          aria-label="Follow-up suggestions"
        >
          {quickReplies.slice(0, 3).map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={disabled}
              onClick={() => void onSend(reply)}
              className="min-h-8 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {reply}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-end gap-2">
        <div className="relative flex-1">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            disabled={disabled || isStreaming}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={disabled ? 'Chat temporarily paused...' : 'Ask about Abhishek...'}
            aria-label="Type your message"
            className="max-h-28 min-h-11 w-full resize-none rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none disabled:opacity-60"
          />
          {nearLimit ? (
            <span
              className={`pointer-events-none absolute right-2.5 bottom-1.5 text-[10px] tabular-nums ${
                overLimit ? 'font-semibold text-[var(--status-error)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {remaining}
            </span>
          ) : null}
        </div>

        {isStreaming ? (
          <button
            type="button"
            onClick={onAbort}
            aria-label="Stop generating"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--status-error)] hover:text-[var(--status-error)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canSend}
            onClick={() => void submit()}
            aria-label="Send message"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] accent-gradient-bg text-[#050a14] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] disabled:opacity-40"
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
