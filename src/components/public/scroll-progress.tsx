'use client';

import { motion, useScroll, useSpring } from 'motion/react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * Fixed top scroll-progress bar rendered in the teal-to-sky accent gradient.
 */
export function ScrollProgressBar() {
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-[60] h-[2.5px] origin-left bg-accent-gradient pointer-events-none"
      style={{ scaleX: reducedMotion ? scrollYProgress : smoothProgress }}
    />
  );
}
