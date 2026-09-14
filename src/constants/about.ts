export const ABOUT_STRENGTH_ICON_KEYS = [
  'cpu',
  'layers',
  'server',
  'database',
  'shield',
  'sparkles',
  'zap',
  'code',
  'workflow',
  'globe',
] as const;

export type AboutStrengthIconKey = (typeof ABOUT_STRENGTH_ICON_KEYS)[number];

export const ABOUT_UI_CONFIG = {
  FOCUS_ROTATE_INTERVAL_MS: 3600,
} as const;

export const CAREER_CLOCK_RING_CONFIG = {
  SIZE: 176,
  STROKE_WIDTH: 10,
  RADIUS: 76,
  CIRCUMFERENCE: 2 * Math.PI * 76,
} as const;
