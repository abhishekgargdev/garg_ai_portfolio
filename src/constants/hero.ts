export const ORBIT_TECH_ICON_KEYS = [
  'react',
  'nextjs',
  'nodejs',
  'typescript',
  'mongodb',
  'postgresql',
  'docker',
  'aws',
  'tailwind',
  'ai',
  'redis',
  'git',
] as const;

export type OrbitTechIconKey = (typeof ORBIT_TECH_ICON_KEYS)[number];

export const HERO_SOCIAL_PLATFORMS = [
  'github',
  'linkedin',
  'email',
  'x',
  'website',
  'youtube',
] as const;

export type HeroSocialPlatform = (typeof HERO_SOCIAL_PLATFORMS)[number];

export const HERO_ORBIT_CONFIG = {
  /** Number of orbit items shown on compact mobile viewports to keep rings legible */
  MOBILE_MAX_ITEMS: 5,
  /** Maximum items positioned on the inner ring on desktop; remainder go to outer ring */
  DESKTOP_INNER_RING_COUNT: 4,
  /** Maximum items positioned on the inner ring on mobile */
  MOBILE_INNER_RING_COUNT: 2,
  /** Responsive Cloudinary width breakpoints for the circular hero portrait */
  PORTRAIT_WIDTH_SET: [256, 384, 512, 640] as const,
} as const;

export const RESUME_DOWNLOAD_RATE_LIMIT = {
  MAX_REQUESTS: 20,
  WINDOW_SECONDS: 60,
} as const;
