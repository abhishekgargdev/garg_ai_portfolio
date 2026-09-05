'use client';

import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftAdornment?: ReactNode;
  rightAdornment?: ReactNode;
}

export function Input({
  className,
  hasError,
  leftAdornment,
  rightAdornment,
  ...props
}: InputProps) {
  const baseClass = cn(
    'min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-solid)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60',
    hasError && 'border-[var(--status-danger)] focus:border-[var(--status-danger)]',
    leftAdornment ? 'pl-9' : '',
    rightAdornment ? 'pr-9' : '',
    className,
  );

  if (!leftAdornment && !rightAdornment) {
    return <input className={baseClass} aria-invalid={hasError || undefined} {...props} />;
  }

  return (
    <div className="relative flex w-full items-center">
      {leftAdornment && (
        <span className="pointer-events-none absolute left-3 flex items-center text-[var(--text-muted)]">
          {leftAdornment}
        </span>
      )}
      <input className={baseClass} aria-invalid={hasError || undefined} {...props} />
      {rightAdornment && (
        <span className="absolute right-3 flex items-center text-[var(--text-muted)]">
          {rightAdornment}
        </span>
      )}
    </div>
  );
}
