'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  className?: string;
}

export function CodeBlock({
  code,
  language = 'typescript',
  filename,
  showLineNumbers = true,
  className,
}: CodeBlockProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast({ variant: 'success', title: 'Copied to clipboard' });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ variant: 'error', title: 'Unable to copy to clipboard' });
    }
  };

  const lines = code.trimEnd().split('\n');

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-4 py-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          {filename && <span className="font-medium text-[var(--text-primary)]">{filename}</span>}
          {filename && <span aria-hidden="true">·</span>}
          <span>{language}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <pre className="overflow-x-auto p-4 text-xs leading-6 text-[var(--text-secondary)]">
        <code>
          {lines.map((line, index) => (
            <div key={index} className="table-row">
              {showLineNumbers && (
                <span className="table-cell select-none pr-4 text-right text-[var(--text-muted)]/60 tabular-numerals">
                  {index + 1}
                </span>
              )}
              <span className="table-cell whitespace-pre">{line || ' '}</span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}
