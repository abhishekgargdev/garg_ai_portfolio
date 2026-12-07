'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * Branded first-load splash overlay (minimum 400ms) that smoothly fades out.
 */
export function GlobalLoader() {
  const [visible, setVisible] = useState(true);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 240);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.25 }}
          aria-hidden="true"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--bg-canvas)]"
        >
          <div className="relative flex h-16 w-16 items-center justify-center">
            <div
              className="absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--accent-teal)] border-r-[var(--accent-sky)] animate-spin"
              style={{ animationDuration: reducedMotion ? '0s' : '0.9s' }}
            />
            <span className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              AG
            </span>
          </div>
          <p className="mt-3 text-xs font-medium tracking-wider uppercase text-[var(--text-muted)]">
            Abhishek Garg
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
