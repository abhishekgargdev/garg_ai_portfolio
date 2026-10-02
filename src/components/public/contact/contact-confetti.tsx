'use client';

import { motion } from 'motion/react';
import { Check, RefreshCw } from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { Button } from '@/components/ui/button';

interface ConfettiPiece {
  id: number;
  x: number;
  y: number;
  rotate: number;
  color: string;
  size: number;
}

const CONFETTI_PIECES: ConfettiPiece[] = [
  { id: 1, x: -120, y: -85, rotate: -140, color: '#14B8A6', size: 8 },
  { id: 2, x: -85, y: -115, rotate: 95, color: '#0EA5E9', size: 7 },
  { id: 3, x: -45, y: -130, rotate: -65, color: '#34D399', size: 9 },
  { id: 4, x: 0, y: -135, rotate: 160, color: '#38BDF8', size: 8 },
  { id: 5, x: 48, y: -125, rotate: -110, color: '#14B8A6', size: 7 },
  { id: 6, x: 92, y: -108, rotate: 130, color: '#FBBF24', size: 8 },
  { id: 7, x: 125, y: -78, rotate: -80, color: '#0EA5E9', size: 9 },
  { id: 8, x: -108, y: -35, rotate: 115, color: '#5EEAD4', size: 6 },
  { id: 9, x: 108, y: -32, rotate: -135, color: '#7DD3FC', size: 7 },
  { id: 10, x: -68, y: -62, rotate: 75, color: '#34D399', size: 6 },
  { id: 11, x: 70, y: -64, rotate: -95, color: '#2DD4BF', size: 7 },
  { id: 12, x: -24, y: -92, rotate: 145, color: '#38BDF8', size: 6 },
  { id: 13, x: 26, y: -96, rotate: -120, color: '#FBBF24', size: 6 },
  { id: 14, x: -132, y: -12, rotate: 60, color: '#14B8A6', size: 6 },
  { id: 15, x: 134, y: -14, rotate: -70, color: '#0EA5E9', size: 6 },
];

export interface ContactSuccessCelebrationProps {
  senderName: string;
  referenceId?: string;
  onSendAnother: () => void;
}

/**
 * Animated confirmation state with a celebratory check mark and confetti burst
 * that gracefully disables motion when `prefers-reduced-motion` is enabled.
 */
export function ContactSuccessCelebration({
  senderName,
  referenceId,
  onSendAnother,
}: ContactSuccessCelebrationProps) {
  const reduced = usePrefersReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex flex-col items-center justify-center overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-accent)] bg-[var(--bg-surface)]/80 px-6 py-12 text-center"
    >
      <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
        {!reduced &&
          CONFETTI_PIECES.map((piece) => (
            <motion.span
              key={piece.id}
              aria-hidden="true"
              initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
              animate={{
                opacity: [1, 1, 0],
                x: piece.x,
                y: [0, piece.y, piece.y + 42],
                scale: [0.4, 1.1, 0.7],
                rotate: piece.rotate,
              }}
              transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
              style={{
                width: piece.size,
                height: piece.size,
                backgroundColor: piece.color,
              }}
              className="pointer-events-none absolute rounded-[2px]"
            />
          ))}

        <motion.div
          initial={reduced ? false : { scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-gradient text-[var(--text-inverse)] shadow-[var(--shadow-glow)]"
        >
          <Check className="h-8 w-8 stroke-[2.75]" aria-hidden="true" />
        </motion.div>
      </div>

      <h3 className="text-xl font-bold text-[var(--text-primary)]">
        Message sent, {senderName}!
      </h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
        Thanks for reaching out. Your note is in my inbox and an acknowledgement is on its way. I
        typically reply within 24 hours.
      </p>

      {referenceId && (
        <p className="mt-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] tabular-numerals">
          Reference: {referenceId.slice(0, 12)}
        </p>
      )}

      <div className="mt-6">
        <Button
          variant="outline"
          size="sm"
          onClick={onSendAnother}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Send another message
        </Button>
      </div>
    </div>
  );
}
