'use client';

import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * Geometric rotating security emblem for the desktop /admin/login brand panel.
 * Respects prefers-reduced-motion by rendering a static vector when enabled.
 */
export function SecurityEmblemSvg() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <div className="relative flex h-64 w-64 items-center justify-center" aria-hidden="true">
      {/* Soft radial glow behind the emblem */}
      <div
        className="pointer-events-none absolute inset-6 rounded-full opacity-40 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, var(--accent-from) 0%, var(--accent-to) 55%, transparent 75%)',
        }}
      />

      <svg
        viewBox="0 0 280 280"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative h-full w-full drop-shadow-[0_0_24px_rgba(20,184,166,0.25)]"
      >
        <defs>
          <linearGradient id="ag-sec-grad" x1="28" y1="28" x2="252" y2="252" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent-from)" />
            <stop offset="100%" stopColor="var(--accent-to)" />
          </linearGradient>
          <linearGradient id="ag-shield-fill" x1="140" y1="84" x2="140" y2="196" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent-from)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--accent-to)" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {/* Outer rotating orbital ring */}
        <motion.g
          style={{ transformOrigin: '140px 140px' }}
          animate={reducedMotion ? undefined : { rotate: 360 }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 44, repeat: Infinity, ease: 'linear' }
          }
        >
          <circle
            cx="140"
            cy="140"
            r="122"
            stroke="url(#ag-sec-grad)"
            strokeOpacity="0.4"
            strokeWidth="1.25"
            strokeDasharray="6 10"
          />
          <circle cx="140" cy="18" r="3.5" fill="var(--accent-from)" />
          <circle cx="262" cy="140" r="2.5" fill="var(--accent-to)" fillOpacity="0.85" />
          <circle cx="140" cy="262" r="3" fill="var(--accent-to)" />
          <circle cx="18" cy="140" r="2.5" fill="var(--accent-from)" fillOpacity="0.85" />
        </motion.g>

        {/* Counter-rotating precision dial */}
        <motion.g
          style={{ transformOrigin: '140px 140px' }}
          animate={reducedMotion ? undefined : { rotate: -360 }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 30, repeat: Infinity, ease: 'linear' }
          }
        >
          <circle
            cx="140"
            cy="140"
            r="96"
            stroke="url(#ag-sec-grad)"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeDasharray="42 18 10 18"
          />
          <path
            d="M140 38V48M242 140H232M140 242V232M38 140H48"
            stroke="url(#ag-sec-grad)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </motion.g>

        {/* Inner slow-rotating hexagon frame */}
        <motion.g
          style={{ transformOrigin: '140px 140px' }}
          animate={reducedMotion ? undefined : { rotate: 360 }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 60, repeat: Infinity, ease: 'linear' }
          }
        >
          <polygon
            points="140,64 206,102 206,178 140,216 74,178 74,102"
            stroke="url(#ag-sec-grad)"
            strokeOpacity="0.32"
            strokeWidth="1.25"
            fill="none"
          />
        </motion.g>

        {/* Center static shield */}
        <path
          d="M140 86L184 103V139C184 166.5 165.4 189.2 140 198C114.6 189.2 96 166.5 96 139V103L140 86Z"
          fill="url(#ag-shield-fill)"
          stroke="url(#ag-sec-grad)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Lock body & shackle inside shield */}
        <path
          d="M128 135V126C128 119.373 133.373 114 140 114C146.627 114 152 119.373 152 126V135"
          stroke="url(#ag-sec-grad)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <rect
          x="122"
          y="135"
          width="36"
          height="28"
          rx="6"
          fill="var(--bg-surface)"
          fillOpacity="0.88"
          stroke="url(#ag-sec-grad)"
          strokeWidth="2"
        />
        <circle cx="140" cy="147" r="3.2" fill="var(--accent-from)" />
        <path
          d="M140 150V156"
          stroke="var(--accent-to)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
