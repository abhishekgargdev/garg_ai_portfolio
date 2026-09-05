'use client';

import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = 'left',
  className,
}: SectionHeaderProps) {
  const reduced = usePrefersReducedMotion();

  return (
    <div
      className={cn(
        'space-y-3',
        align === 'center' && 'mx-auto max-w-2xl text-center',
        className,
      )}
    >
      {eyebrow && (
        <p className="text-xs font-semibold tracking-wider text-[var(--accent-solid)]">
          {eyebrow}
        </p>
      )}
      <h2
        className="font-bold tracking-tight text-[var(--text-primary)]"
        style={{ fontSize: 'var(--text-h2)', lineHeight: 1.2 }}
      >
        {title}
      </h2>
      <div
        className={cn(
          'h-[3px] w-16 overflow-hidden rounded-full bg-[var(--bg-elevated)]',
          align === 'center' && 'mx-auto',
        )}
      >
        {reduced ? (
          <div className="h-full w-full bg-accent-gradient" />
        ) : (
          <motion.div
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: 'left' }}
            className="h-full w-full bg-accent-gradient"
          />
        )}
      </div>
      {subtitle && (
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] md:text-base">
          {subtitle}
        </p>
      )}
    </div>
  );
}
