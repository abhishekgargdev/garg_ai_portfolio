import { z } from 'zod';
import { NAV_GROUPS, NAV_ICON_KEYS, NAV_STYLES } from '@/constants/navigation';

export const navGroupSchema = z.enum(NAV_GROUPS);
export const navStyleSchema = z.enum(NAV_STYLES);
export const navIconKeySchema = z.enum(NAV_ICON_KEYS);

export const navItemSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Key is required.')
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'Key must be lowercase letters, numbers, or hyphens.'),
    label: z.string().trim().min(1, 'Label is required.').max(32),
    sectionId: z
      .string()
      .trim()
      .max(48)
      .regex(/^[a-z0-9-]*$/, 'Section ID must be lowercase alphanumeric or hyphens.')
      .optional(),
    route: z
      .string()
      .trim()
      .max(120)
      .refine(
        (val) => !val || val.startsWith('/'),
        'Route must start with /',
      )
      .optional(),
    icon: navIconKeySchema.default('compass'),
    group: navGroupSchema.default('story'),
    description: z.string().trim().max(120).default(''),
    priority: z.coerce.number().int().min(1).max(99).default(10),
    visible: z.boolean().default(true),
    showInDock: z.boolean().default(false),
  })
  .refine((item) => Boolean(item.sectionId || item.route), {
    message: 'Each nav item must define a sectionId or a route.',
  });

export const navigationConfigSchema = z.object({
  navItems: z.array(navItemSchema).min(1).max(24),
  navStyle: navStyleSchema.default('island'),
  maxPrimaryItems: z.coerce.number().int().min(2).max(8).default(5),
  ctaLabel: z.string().trim().min(1).max(24).default('Contact'),
  ctaTarget: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine(
      (val) => val.startsWith('#') || val.startsWith('/'),
      'CTA target must be an in-page anchor (#section) or internal route (/path).',
    )
    .default('#contact'),
  showDotRail: z.boolean().default(true),
  showCommandPalette: z.boolean().default(true),
  showProgressRing: z.boolean().default(true),
});

export const updateNavigationConfigSchema = navigationConfigSchema.partial();
