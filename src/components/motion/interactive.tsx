'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { usePathname } from 'next/navigation';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

interface MagneticButtonProps {
  children: ReactNode;
  strength?: number;
  className?: string;
}

export function MagneticButton({ children, strength = 0.22, className }: MagneticButtonProps) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    setOffset({ x: relX * strength, y: relY * strength });
  };

  const handleLeave = () => setOffset({ x: 0, y: 0 });

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      animate={reduced ? undefined : { x: offset.x, y: offset.y }}
      transition={{ type: 'spring', stiffness: 260, damping: 18, mass: 0.5 }}
      className={cn('inline-block', className)}
    >
      {children}
    </motion.div>
  );
}

interface TiltCardProps {
  children: ReactNode;
  maxTilt?: number;
  className?: string;
}

export function TiltCard({ children, maxTilt = 6, className }: TiltCardProps) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rotateX: -py * maxTilt * 2, rotateY: px * maxTilt * 2 });
  };

  const handleLeave = () => setTilt({ rotateX: 0, rotateY: 0 });

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      animate={reduced ? undefined : tilt}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
      style={{ transformStyle: 'preserve-3d', perspective: 900 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface CountUpProps {
  to: number;
  durationMs?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}

export function CountUp({
  to,
  durationMs = 1100,
  suffix = '',
  prefix = '',
  className,
}: CountUpProps) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true });
  const [animatedValue, setAnimatedValue] = useState(0);

  useEffect(() => {
    if (!inView || reduced) return;

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedValue(Math.round(to * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [inView, to, durationMs, reduced]);

  const value = reduced ? to : animatedValue;

  return (
    <span ref={ref} className={cn('tabular-numerals', className)}>
      {prefix}
      {value.toLocaleString()}
      {suffix}
    </span>
  );
}

interface TextRevealProps {
  text: string;
  className?: string;
  wordClassName?: string;
  delay?: number;
}

export function TextReveal({ text, className, wordClassName, delay = 0 }: TextRevealProps) {
  const reduced = usePrefersReducedMotion();
  const words = text.split(' ');

  if (reduced) {
    return <span className={cn(className, wordClassName)}>{text}</span>;
  }

  return (
    <span className={cn('inline-flex flex-wrap gap-x-[0.28em]', className)}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden pb-[0.06em]">
          <motion.span
            className={cn('inline-block', wordClassName)}
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{
              duration: 0.45,
              delay: delay + idx * 0.045,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

interface TypewriterProps {
  phrases: string[];
  typingSpeedMs?: number;
  pauseMs?: number;
  className?: string;
}

export function Typewriter({
  phrases,
  typingSpeedMs = 62,
  pauseMs = 1900,
  className,
}: TypewriterProps) {
  const reduced = usePrefersReducedMotion();
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (reduced || phrases.length === 0) return;
    const current = phrases[phraseIdx] ?? '';

    const timer = setTimeout(
      () => {
        if (!deleting) {
          if (charIdx < current.length) {
            setCharIdx((c) => c + 1);
          } else {
            setDeleting(true);
          }
        } else if (charIdx > 0) {
          setCharIdx((c) => c - 1);
        } else {
          setDeleting(false);
          setPhraseIdx((idx) => (idx + 1) % phrases.length);
        }
      },
      !deleting && charIdx === current.length ? pauseMs : deleting ? typingSpeedMs / 2 : typingSpeedMs,
    );

    return () => clearTimeout(timer);
  }, [charIdx, deleting, phraseIdx, phrases, typingSpeedMs, pauseMs, reduced]);

  const displayed = reduced ? phrases[0] ?? '' : (phrases[phraseIdx] ?? '').slice(0, charIdx);

  return (
    <span className={cn('inline-flex items-center', className)}>
      <span>{displayed}</span>
      {!reduced && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-[1.05em] w-[2px] bg-[var(--accent-solid)] animate-pulse"
        />
      )}
    </span>
  );
}

interface MarqueeProps {
  items: string[];
  className?: string;
}

export function Marquee({ items, className }: MarqueeProps) {
  const doubled = [...items, ...items];
  return (
    <div
      className={cn(
        'relative w-full overflow-hidden border-y border-[var(--border-subtle)] py-3 select-none',
        className,
      )}
    >
      <div className="ag-marquee-track flex w-max items-center gap-8 whitespace-nowrap text-sm font-medium text-[var(--text-muted)]">
        {doubled.map((item, idx) => (
          <span key={`${item}-${idx}`} className="inline-flex items-center gap-8">
            <span>{item}</span>
            <span aria-hidden="true" className="text-[var(--accent-solid)]">
              ·
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();

  if (reduced) {
    return <>{children}</>;
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
