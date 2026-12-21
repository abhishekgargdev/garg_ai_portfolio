'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  Atom,
  Box,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileCode2,
  GitBranch,
  HardDrive,
  Layers,
  Server,
  Wind,
} from 'lucide-react';
import { HERO_ORBIT_CONFIG, type OrbitTechIconKey } from '@/constants/hero';
import { useMobile } from '@/hooks/use-mobile';
import { cloudinaryPortraitLoader, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { cn, sanitizeUrl } from '@/lib/utils';
import { TiltCard } from '@/components/motion';
import { Tooltip } from '@/components/ui';
import type { OrbitTech, ProfileImage } from '@/types/profile';

interface TechOrbitProps {
  image: ProfileImage;
  fullName: string;
  orbitTech: OrbitTech[];
}

function renderTechIcon(iconKey: OrbitTechIconKey) {
  const cls = 'h-4 w-4 sm:h-[18px] sm:w-[18px]';
  switch (iconKey) {
    case 'react':
      return <Atom className={cls} aria-hidden="true" />;
    case 'nextjs':
      return <Layers className={cls} aria-hidden="true" />;
    case 'nodejs':
      return <Server className={cls} aria-hidden="true" />;
    case 'typescript':
      return <FileCode2 className={cls} aria-hidden="true" />;
    case 'mongodb':
      return <Database className={cls} aria-hidden="true" />;
    case 'postgresql':
      return <HardDrive className={cls} aria-hidden="true" />;
    case 'docker':
      return <Box className={cls} aria-hidden="true" />;
    case 'aws':
      return <Cloud className={cls} aria-hidden="true" />;
    case 'tailwind':
      return <Wind className={cls} aria-hidden="true" />;
    case 'ai':
      return <Cpu className={cls} aria-hidden="true" />;
    case 'git':
      return <GitBranch className={cls} aria-hidden="true" />;
    default:
      return <Code2 className={cls} aria-hidden="true" />;
  }
}

interface OrbitRingProps {
  items: OrbitTech[];
  radiusPercent: number;
  ringClassName: string;
  counterClassName: string;
  sizeClassName: string;
}

function OrbitRing({
  items,
  radiusPercent,
  ringClassName,
  counterClassName,
  sizeClassName,
}: OrbitRingProps) {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        'pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[var(--border-strong)]',
        sizeClassName,
      )}
    >
      <div className={cn('relative h-full w-full', ringClassName)}>
        {items.map((tech, index) => {
          const angle = (index / items.length) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + radiusPercent * Math.cos(angle);
          const y = 50 + radiusPercent * Math.sin(angle);

          return (
            <div
              key={`${tech.name}-${index}`}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${x.toFixed(3)}%`,
                top: `${y.toFixed(3)}%`,
              }}
            >
              <div className={counterClassName}>
                <Tooltip content={tech.name} side="top">
                  <button
                    type="button"
                    aria-label={tech.name}
                    style={{ color: tech.color }}
                    className="group inline-flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass-strong)] shadow-[var(--shadow-card)] backdrop-blur-md transition-all duration-200 hover:scale-125 hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-glow)] focus-visible:scale-110 cursor-pointer"
                  >
                    {renderTechIcon(tech.iconKey)}
                  </button>
                </Tooltip>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Circular portrait with gradient ring, ambient glow, gentle float, desktop 3D tilt,
 * and dual counter-rotating dashed tech orbit rings with upright tooltips.
 */
export function TechOrbit({ image, fullName, orbitTech }: TechOrbitProps) {
  const isMobile = useMobile();

  const visibleItems = isMobile
    ? orbitTech.slice(0, HERO_ORBIT_CONFIG.MOBILE_MAX_ITEMS)
    : orbitTech;

  const innerCount = isMobile
    ? HERO_ORBIT_CONFIG.MOBILE_INNER_RING_COUNT
    : HERO_ORBIT_CONFIG.DESKTOP_INNER_RING_COUNT;

  const innerItems = visibleItems.slice(0, innerCount);
  const outerItems = visibleItems.slice(innerCount);

  const safeImageUrl = sanitizeUrl(image.url) || '/images/profile-avatar.jpg';
  const [fallbackState, setFallbackState] = useState<{
    url: string;
    stage: 'transformed' | 'direct' | 'local';
  }>({ url: safeImageUrl, stage: 'transformed' });

  const fallbackStage = fallbackState.url === safeImageUrl ? fallbackState.stage : 'transformed';

  const effectiveSrc =
    fallbackStage === 'local' ? '/images/profile-avatar.jpg' : safeImageUrl;
  const useCloudinaryLoader =
    fallbackStage === 'transformed' && isCloudinaryUrl(effectiveSrc);

  const handleImageError = () => {
    setFallbackState(() => {
      if (fallbackStage === 'transformed' && isCloudinaryUrl(safeImageUrl)) {
        return { url: safeImageUrl, stage: 'direct' };
      }
      if (fallbackStage !== 'local' && effectiveSrc !== '/images/profile-avatar.jpg') {
        return { url: safeImageUrl, stage: 'local' };
      }
      return { url: safeImageUrl, stage: fallbackStage };
    });
  };

  const portraitCard = (
    <div className="ag-float relative z-10 h-44 w-44 sm:h-52 sm:w-52 lg:h-60 lg:w-60 rounded-full p-[3px] bg-accent-gradient shadow-[var(--shadow-glow)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-full bg-accent-gradient opacity-25 blur-2xl"
      />
      <div className="relative h-full w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
        <Image
          key={`${effectiveSrc}-${fallbackStage}`}
          src={effectiveSrc}
          alt={image.alt || fullName}
          fill
          priority
          sizes="(max-width: 640px) 176px, (max-width: 1024px) 208px, 240px"
          loader={useCloudinaryLoader ? cloudinaryPortraitLoader : undefined}
          unoptimized={!useCloudinaryLoader && effectiveSrc.startsWith('http')}
          referrerPolicy="no-referrer"
          className="object-cover object-center"
          onError={handleImageError}
        />
      </div>
    </div>
  );

  return (
    <div className="relative mx-auto flex h-[300px] w-[300px] sm:h-[380px] sm:w-[380px] lg:h-[440px] lg:w-[440px] max-w-full items-center justify-center select-none">
      {/* Outer dashed ring (counter-clockwise) */}
      <OrbitRing
        items={outerItems}
        radiusPercent={50}
        ringClassName="ag-orbit-outer"
        counterClassName="ag-orbit-outer-counter"
        sizeClassName="h-[276px] w-[276px] sm:h-[356px] sm:w-[356px] lg:h-[416px] lg:w-[416px]"
      />

      {/* Inner dashed ring (clockwise) */}
      <OrbitRing
        items={innerItems}
        radiusPercent={50}
        ringClassName="ag-orbit-inner"
        counterClassName="ag-orbit-inner-counter"
        sizeClassName="h-[214px] w-[214px] sm:h-[276px] sm:w-[276px] lg:h-[322px] lg:w-[322px]"
      />

      {/* Center Portrait (3D tilt enabled on desktop, static on mobile touch) */}
      {isMobile ? (
        portraitCard
      ) : (
        <TiltCard maxTilt={8} className="relative z-10">
          {portraitCard}
        </TiltCard>
      )}
    </div>
  );
}
