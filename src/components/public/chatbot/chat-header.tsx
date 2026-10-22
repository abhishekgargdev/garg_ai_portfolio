'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  Bot,
  Download,
  Info,
  Minus,
  MoreVertical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';

export interface ChatHeaderProps {
  botName: string;
  avatar?: string;
  isOffline: boolean;
  hasMessages: boolean;
  consentText: string;
  onMinimize: () => void;
  onRestartChat: () => void;
  onClearChat: () => Promise<void>;
  onDownloadTranscript: () => void;
  onTogglePrivacy: () => void;
}

export function ChatHeader({
  botName,
  avatar,
  isOffline,
  hasMessages,
  onMinimize,
  onRestartChat,
  onClearChat,
  onDownloadTranscript,
  onTogglePrivacy,
}: ChatHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearChat();
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-accent)] bg-[var(--bg-elevated)]">
            {avatar && !avatarFailed ? (
              <Image
                src={avatar}
                alt={botName}
                fill
                sizes="36px"
                referrerPolicy="no-referrer"
                className="object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <Bot className="h-4 w-4 text-[var(--accent-teal)]" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">{botName}</h2>
            <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isOffline ? 'bg-[var(--status-warning)]' : 'bg-[var(--status-success)]'
                }`}
                aria-hidden="true"
              />
              <span>{isOffline ? 'Offline' : 'Online'}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Chat options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-12 z-30 w-48 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-elevated)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRestartChat();
                  }}
                  className="flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                  <span>New chat</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasMessages}
                  onClick={() => {
                    setMenuOpen(false);
                    onDownloadTranscript();
                  }}
                  className="flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--accent-sky)]" aria-hidden="true" />
                  <span>Download transcript</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onTogglePrivacy();
                  }}
                  className="flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                >
                  <Info className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>Privacy info</span>
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmClearOpen(true);
                  }}
                  className="flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-medium text-[var(--status-error)] hover:bg-[var(--bg-surface)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear my chat</span>
                </button>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize chat"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleConfirmClear}
        title="Clear your chat history?"
        description="This permanently deletes your current conversation messages from this browser session and starts a fresh chat."
        confirmLabel="Clear chat"
        variant="danger"
        isLoading={clearing}
      />
    </>
  );
}
