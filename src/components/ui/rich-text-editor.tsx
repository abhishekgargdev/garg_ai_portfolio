'use client';

import { useState } from 'react';
import Markdown from 'react-markdown';
import { Bold, Code, Eye, Italic, Link2, List, PencilLine } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  rows?: number;
  className?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write your reply...',
  disabled = false,
  rows = 6,
  className,
}: RichTextEditorProps) {
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  const insertToken = (prefix: string, suffix = '') => {
    const next = `${value}${value.endsWith('\n') || value === '' ? '' : ' '}${prefix}text${suffix}`;
    onChange(next);
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled || mode === 'preview'}
            onClick={() => insertToken('**', '**')}
            aria-label="Bold"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || mode === 'preview'}
            onClick={() => insertToken('*', '*')}
            aria-label="Italic"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || mode === 'preview'}
            onClick={() => insertToken('\n- ', '')}
            aria-label="Bullet list"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || mode === 'preview'}
            onClick={() => insertToken('`', '`')}
            aria-label="Inline code"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Code className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || mode === 'preview'}
            onClick={() => insertToken('[', '](https://)')}
            aria-label="Insert link"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setMode('write')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer',
              mode === 'write'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <PencilLine className="h-3 w-3" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer',
              mode === 'preview'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Eye className="h-3 w-3" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {mode === 'write' ? (
        <textarea
          value={value}
          rows={rows}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full resize-y bg-transparent px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
        />
      ) : (
        <div className="min-h-[140px] space-y-2 px-4 py-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {value.trim() ? (
            <Markdown>{value}</Markdown>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Nothing to preview yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
