'use client';

import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  placeholder?: string;
  hasError?: boolean;
}

export function Select({
  className,
  children,
  options,
  placeholder,
  hasError,
  ...props
}: SelectProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={cn(
        'min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors focus:border-[var(--accent-solid)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer',
        hasError && 'border-[var(--status-danger)] focus:border-[var(--status-danger)]',
        className,
      )}
      {...props}
    >
      {placeholder && (
        <option value="" disabled={props.required}>
          {placeholder}
        </option>
      )}
      {options
        ? options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))
        : children}
    </select>
  );
}
