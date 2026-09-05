import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[var(--radius-sm)] px-2 py-0.5 text-xs font-medium border',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
        accent: 'bg-[var(--accent-soft)] text-[var(--accent-solid)] border-[var(--border-accent)]',
        success: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-transparent',
        warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-transparent',
        danger: 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-transparent',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
