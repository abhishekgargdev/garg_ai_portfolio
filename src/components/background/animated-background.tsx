'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

const emptySubscribe = () => () => {};

function getLowPowerSnapshot(): boolean {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 4 : 4;
  const connection =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      : undefined;
  return cores <= 2 || Boolean(connection?.saveData);
}

export interface AnimatedBackgroundProps {
  /** 'intense' boosts aurora luminance and particle network density (e.g. admin login panel). */
  variant?: 'default' | 'intense';
  /** 'absolute' confines the background to its positioned parent instead of the full viewport. */
  containerMode?: 'fixed' | 'absolute';
  className?: string;
}

/**
 * Layered background behind content (pointer-events: none):
 * (a) slow-moving teal & sky aurora mesh blobs,
 * (b) 60fps canvas particle network with mouse interaction, DPR cap of 2, tab-hidden pause,
 * (c) subtle architectural grid overlay,
 * (d) faint scroll parallax (in fixed mode).
 * Gracefully degrades to a static gradient on reduced motion or low-power devices.
 */
export function AnimatedBackground({
  variant = 'default',
  containerMode = 'fixed',
  className = '',
}: AnimatedBackgroundProps = {}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parallaxRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const { theme } = useTheme();
  const lowPower = useSyncExternalStore(emptySubscribe, getLowPowerSnapshot, () => false);

  const isIntense = variant === 'intense';
  const isAbsolute = containerMode === 'absolute';

  // Faint compositor-only scroll parallax on aurora layer (fixed viewport mode only)
  useEffect(() => {
    if (reducedMotion || lowPower || isAbsolute) return;
    let rafId = 0;

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = parallaxRef.current;
        if (!el) return;
        const offset = Math.min(window.scrollY * 0.06, 90);
        el.style.transform = `translate3d(0, ${-offset}px, 0)`;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, lowPower, isAbsolute]);

  // Canvas particle network
  useEffect(() => {
    if (reducedMotion || lowPower) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const measureBounds = () => {
      if (isAbsolute) {
        const rect = container.getBoundingClientRect();
        return {
          width: Math.max(1, Math.floor(rect.width)),
          height: Math.max(1, Math.floor(rect.height)),
        };
      }
      return {
        width: window.innerWidth,
        height: window.innerHeight,
      };
    };

    let { width, height } = measureBounds();
    let rafId = 0;
    let isDocHidden = document.hidden;
    let isInViewport = true;
    let isPaused = isDocHidden || !isInViewport;
    const mouse = { x: -9999, y: -9999, active: false };

    const isDark = theme === 'dark';
    const particleColor = isIntense
      ? isDark
        ? 'rgba(45, 212, 191, 0.78)'
        : 'rgba(13, 148, 136, 0.5)'
      : isDark
        ? 'rgba(20, 184, 166, 0.55)'
        : 'rgba(13, 148, 136, 0.34)';
    const lineBaseColor = isDark ? [14, 165, 233] : [2, 132, 199];
    const lineMaxAlpha = isIntense ? (isDark ? 0.36 : 0.22) : isDark ? 0.22 : 0.13;
    const speedScale = isIntense ? 0.52 : 0.35;

    const createParticles = (): Particle[] => {
      const baseCount = width < 768 ? 30 : width < 1280 ? 55 : 80;
      const count = isIntense ? Math.min(95, Math.round(baseCount * 1.45)) : baseCount;
      return Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * speedScale,
        vy: (Math.random() - 0.5) * speedScale,
        radius: (isIntense ? 1.45 : 1.2) + Math.random() * (isIntense ? 1.65 : 1.4),
      }));
    };

    let particles = createParticles();

    const resize = () => {
      const bounds = measureBounds();
      width = bounds.width;
      height = bounds.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles();
    };

    resize();

    const onMouseMove = (e: MouseEvent) => {
      if (isAbsolute) {
        const rect = container.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        if (relX >= 0 && relX <= rect.width && relY >= 0 && relY <= rect.height) {
          mouse.x = relX;
          mouse.y = relY;
          mouse.active = true;
        } else {
          mouse.active = false;
        }
        return;
      }
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };

    const onMouseLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const syncPauseState = () => {
      isPaused = isDocHidden || !isInViewport;
      if (!isPaused && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onVisibilityChange = () => {
      isDocHidden = document.hidden;
      syncPauseState();
    };

    const draw = () => {
      if (isPaused) {
        rafId = 0;
        return;
      }

      const maxDist = isIntense ? (width < 768 ? 120 : 155) : width < 768 ? 105 : 135;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (mouse.active) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          const pullRadius = isIntense ? 170 : 140;
          if (dist > 1 && dist < pullRadius) {
            const pull = (1 - dist / pullRadius) * (isIntense ? 0.02 : 0.014);
            p.vx += (dx / dist) * pull;
            p.vy += (dy / dist) * pull;
          }
        }

        // Gentle velocity damping to maintain calm drift
        p.vx *= 0.992;
        p.vy *= 0.992;
        if (Math.abs(p.vx) < 0.06) p.vx += (Math.random() - 0.5) * 0.02;
        if (Math.abs(p.vy) < 0.06) p.vy += (Math.random() - 0.5) * 0.02;

        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = particleColor;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j += 1) {
          const other = particles[j];
          const dx = p.x - other.x;
          const dy = p.y - other.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * lineMaxAlpha;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(other.x, other.y);
            ctx.strokeStyle = `rgba(${lineBaseColor[0]}, ${lineBaseColor[1]}, ${lineBaseColor[2]}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = isIntense ? 0.95 : 0.8;
            ctx.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (isAbsolute && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => resize());
      resizeObserver.observe(container);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          syncPauseState();
        },
        { threshold: 0.01 },
      );
      intersectionObserver.observe(container);
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseleave', onMouseLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!isPaused) {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onMouseLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, lowPower, theme, isIntense, isAbsolute]);

  const isStatic = reducedMotion || lowPower;
  const blobOpacity = isIntense
    ? theme === 'dark'
      ? 'opacity-55'
      : 'opacity-35'
    : theme === 'dark'
      ? 'opacity-30'
      : 'opacity-20';
  const gridOpacity = isIntense
    ? theme === 'dark'
      ? 'opacity-[0.08]'
      : 'opacity-[0.06]'
    : theme === 'dark'
      ? 'opacity-[0.045]'
      : 'opacity-[0.04]';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none ${isAbsolute ? 'absolute inset-0' : 'fixed inset-0 -z-10'} overflow-hidden select-none ${className}`}
    >
      {/* Layer (a) + (d): Slow-moving aurora mesh with optional scroll parallax */}
      <div
        ref={parallaxRef}
        className="absolute -inset-24 transition-opacity duration-500 will-change-transform"
      >
        <div
          className={`absolute -top-24 left-[8%] h-[34rem] w-[34rem] rounded-full blur-[120px] ${blobOpacity} ${
            isStatic ? '' : 'ag-aurora-a'
          }`}
          style={{
            background: 'radial-gradient(circle, var(--accent-from) 0%, transparent 70%)',
          }}
        />
        <div
          className={`absolute top-[36%] right-[4%] h-[32rem] w-[32rem] rounded-full blur-[130px] ${blobOpacity} ${
            isStatic ? '' : 'ag-aurora-b'
          }`}
          style={{
            background: 'radial-gradient(circle, var(--accent-to) 0%, transparent 70%)',
          }}
        />
        {isIntense && (
          <div
            className={`absolute bottom-[-12%] left-[24%] h-[28rem] w-[28rem] rounded-full blur-[110px] ${blobOpacity}`}
            style={{
              background:
                'radial-gradient(circle, var(--accent-from) 0%, var(--accent-to) 45%, transparent 75%)',
            }}
          />
        )}
      </div>

      {/* Layer (b): Interactive particle network */}
      {!isStatic && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}

      {/* Layer (c): Subtle architectural grid overlay */}
      <div
        className={`absolute inset-0 ${gridOpacity}`}
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: isIntense ? '48px 48px' : '64px 64px',
        }}
      />
    </div>
  );
}

