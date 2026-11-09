export const LINKEDIN_IMAGE_STATUSES = [
  'none',
  'prompt_ready',
  'uploaded',
  'attached',
  'failed',
] as const;
export type LinkedinImageStatus = (typeof LINKEDIN_IMAGE_STATUSES)[number];

export const LINKEDIN_IMAGE_STATUS_LABELS: Record<LinkedinImageStatus, string> = {
  none: 'Needs image',
  prompt_ready: 'Prompt ready',
  uploaded: 'Uploaded',
  attached: 'Image attached',
  failed: 'Upload failed',
};

export const IMAGE_PROMPT_TOOLS = ['general', 'gemini', 'midjourney', 'dalle-style'] as const;
export type ImagePromptTool = (typeof IMAGE_PROMPT_TOOLS)[number];

export const IMAGE_ASPECT_RATIOS = ['1.91:1', '1:1', '4:5'] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

export const IMAGE_ASPECT_RATIO_SPECS: Record<
  ImageAspectRatio,
  { label: string; width: number; height: number; ratio: number; bestFor: string }
> = {
  '1.91:1': {
    label: 'Landscape (1.91:1)',
    width: 1200,
    height: 628,
    ratio: 1200 / 628,
    bestFor: 'Link shares, architecture diagrams, desktop feed cards',
  },
  '1:1': {
    label: 'Square (1:1)',
    width: 1200,
    height: 1200,
    ratio: 1,
    bestFor: 'General tech insights, celebrations, balanced mobile/desktop feed',
  },
  '4:5': {
    label: 'Portrait (4:5)',
    width: 1080,
    height: 1350,
    ratio: 0.8,
    bestFor: 'High-impact mobile feed storytelling and vertical visual concepts',
  },
};

export const MISSING_IMAGE_POLICIES = [
  'block-and-alert',
  'wait-up-to-N-days',
  'post-text-only',
] as const;
export type MissingImagePolicy = (typeof MISSING_IMAGE_POLICIES)[number];

export const MISSING_IMAGE_POLICY_LABELS: Record<MissingImagePolicy, string> = {
  'block-and-alert': 'Block & alert admin (Recommended)',
  'wait-up-to-N-days': 'Wait up to N days, then block',
  'post-text-only': 'Publish text-only fallback',
};

export const LINKEDIN_IMAGE_UPLOAD_LIMITS = {
  MAX_BYTES: 5 * 1024 * 1024, // 5 MB
  RECOMMENDED_MIN_PX: 1080,
  ALLOWED_MIMES: ['image/jpeg', 'image/png', 'image/webp'] as const,
  ALT_TEXT_MAX_CHARS: 125,
  OVERLAY_TEXT_MAX_WORDS: 6,
  ASPECT_RATIO_MIN: 0.5,
  ASPECT_RATIO_MAX: 2.4,
  LINKEDIN_POLL_ATTEMPTS: 8,
  LINKEDIN_POLL_INTERVAL_MS: 1200,
  ALERT_BEFORE_DAYS: [3, 1] as const,
} as const;

export const DEFAULT_IMAGE_STYLE_PROFILE = {
  brandDescription:
    'Modern senior AI & full-stack engineering aesthetic: deep midnight navy canvas (#050A14), refined teal (#14B8A6) to sky (#0EA5E9) directional illumination, crisp architectural geometry, subtle glass depth, high visual clarity, and zero cliché stock-photo clutter.',
  defaultAspectRatio: '1:1' as ImageAspectRatio,
  preferredStyles: [
    'Editorial geometric minimalism',
    'Clean architectural isometric illustration',
    'Structured technical diagram without garbled labels',
  ],
  forbiddenElements: [
    'garbled or misspelled text inside the image',
    'trademarked company logos',
    'depictions of religious deities or sacred idols',
    'distorted national flags or text placed over flags',
    'neon cyberpunk cliché or glowing humanoid robots',
    'watermarks or stock photo badges',
  ],
  colorPalette: ['#050A14', '#0B1221', '#14B8A6', '#0EA5E9', '#F8FAFC', '#94A3B8'],
} as const;
