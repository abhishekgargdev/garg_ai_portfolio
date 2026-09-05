import type { HTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const cardVariants = cva(
  'relative rounded-[var(--radius-lg)] transition-all duration-200',
  {
    variants: {
      variant: {
        glass: 'surface-glass shadow-[var(--shadow-card)]',
        solid: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]',
        gradientBorder:
          'surface-glass shadow-[var(--shadow-card)] before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:p-[1px] before:bg-gradient-to-br before:from-[var(--accent-from)]/45 before:via-transparent before:to-[var(--accent-to)]/45 before:[mask:linear-gradient(#fff_0_0)_content-box,linear-gradient(#fff_0_0)] before:[mask-composite:exclude]',
      },
      interactive: {
        true: 'hover:-translate-y-0.5 hover:shadow-[var(--shadow-glow)] hover:border-[var(--border-accent)]',
        false: '',
      },
      padding: {
        none: 'p-0',
        sm: 'p-4',
        md: 'p-6',
        lg: 'p-8',
      },
    },
    defaultVariants: {
      variant: 'glass',
      interactive: false,
      padding: 'md',
    },
  },
);

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export function Card({ className, variant, interactive, padding, ...props }: CardProps) {
  return (
    <div className={cn(cardVariants({ variant, interactive, padding }), className)} {...props} />
  );
}

export function CardHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>{children}</div>;
}

export function CardTitle({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <h3 className={cn('text-lg font-semibold text-[var(--text-primary)] leading-snug', className)}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <p className={cn('text-sm text-[var(--text-muted)]', className)}>{children}</p>;
}

export function CardContent({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('space-y-4', className)}>{children}</div>;
}

export function CardFooter({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'mt-6 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
