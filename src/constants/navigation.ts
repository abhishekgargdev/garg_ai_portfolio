export const NAV_GROUPS = [
  'story',
  'work',
  'credentials',
  'writing',
  'connect',
] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const NAV_STYLES = ['island', 'classic'] as const;
export type NavStyle = (typeof NAV_STYLES)[number];

export const NAV_ICON_KEYS = [
  'user',
  'compass',
  'sparkles',
  'calendar',
  'briefcase',
  'folder',
  'wrench',
  'quote',
  'graduation-cap',
  'award',
  'trophy',
  'file-text',
  'mail',
  'home',
  'layers',
  'code',
] as const;
export type NavIconKey = (typeof NAV_ICON_KEYS)[number];

export interface NavGroupMeta {
  key: NavGroup;
  label: string;
  order: number;
  description: string;
}

export const NAV_GROUP_META: Record<NavGroup, NavGroupMeta> = {
  story: {
    key: 'story',
    label: 'Story',
    order: 1,
    description: 'Background, timeline, interests, and live shipping cadence.',
  },
  work: {
    key: 'work',
    label: 'Work',
    order: 2,
    description: 'Career impact, production case studies, toolkit, and reviews.',
  },
  credentials: {
    key: 'credentials',
    label: 'Credentials',
    order: 3,
    description: 'Academic foundation, verified certifications, and awards.',
  },
  writing: {
    key: 'writing',
    label: 'Writing',
    order: 4,
    description: 'Technical essays and engineering deep dives.',
  },
  connect: {
    key: 'connect',
    label: 'Connect',
    order: 5,
    description: 'Direct channels for roles, advisory, and collaborations.',
  },
};

export interface DefaultNavItemShape {
  key: string;
  label: string;
  sectionId?: string;
  route?: string;
  icon: NavIconKey;
  group: NavGroup;
  description: string;
  priority: number;
  visible: boolean;
  showInDock: boolean;
}

export const DEFAULT_NAV_ITEMS: DefaultNavItemShape[] = [
  {
    key: 'about',
    label: 'About',
    sectionId: 'about',
    icon: 'user',
    group: 'story',
    description: 'Background, engineering philosophy, and core focus.',
    priority: 1,
    visible: true,
    showInDock: true,
  },
  {
    key: 'projects',
    label: 'Projects',
    sectionId: 'projects',
    icon: 'folder',
    group: 'work',
    description: 'Production AI systems and full-stack case studies.',
    priority: 2,
    visible: true,
    showInDock: true,
  },
  {
    key: 'experience',
    label: 'Experience',
    sectionId: 'experience',
    icon: 'briefcase',
    group: 'work',
    description: 'Roles, technical leadership, and shipped impact.',
    priority: 3,
    visible: true,
    showInDock: true,
  },
  {
    key: 'skills',
    label: 'Skills',
    sectionId: 'skills',
    icon: 'wrench',
    group: 'work',
    description: 'Languages, frameworks, cloud, and LLM stack.',
    priority: 4,
    visible: true,
    showInDock: false,
  },
  {
    key: 'activity',
    label: 'Activity',
    sectionId: 'activity',
    route: '/activity',
    icon: 'calendar',
    group: 'story',
    description: 'Public shipping log, posts, and milestones.',
    priority: 5,
    visible: true,
    showInDock: false,
  },
  {
    key: 'articles',
    label: 'Articles',
    sectionId: 'articles',
    route: '/articles',
    icon: 'file-text',
    group: 'writing',
    description: 'Deep dives on Next.js, TypeScript, and AI systems.',
    priority: 6,
    visible: true,
    showInDock: false,
  },
  {
    key: 'journey',
    label: 'Journey',
    sectionId: 'journey',
    icon: 'compass',
    group: 'story',
    description: 'Career timeline and engineering inflection points.',
    priority: 7,
    visible: true,
    showInDock: false,
  },
  {
    key: 'beyond-the-code',
    label: 'Beyond the Code',
    sectionId: 'beyond-the-code',
    icon: 'sparkles',
    group: 'story',
    description: 'Creative pursuits and perspectives outside code.',
    priority: 8,
    visible: true,
    showInDock: false,
  },
  {
    key: 'testimonials',
    label: 'Testimonials',
    sectionId: 'testimonials',
    icon: 'quote',
    group: 'work',
    description: 'Endorsements from engineering leaders and peers.',
    priority: 9,
    visible: true,
    showInDock: false,
  },
  {
    key: 'education',
    label: 'Education',
    sectionId: 'education',
    icon: 'graduation-cap',
    group: 'credentials',
    description: 'Academic degrees and formal computer science training.',
    priority: 10,
    visible: true,
    showInDock: false,
  },
  {
    key: 'certifications',
    label: 'Certifications',
    sectionId: 'certifications',
    icon: 'award',
    group: 'credentials',
    description: 'Verified cloud, architecture, and AI credentials.',
    priority: 11,
    visible: true,
    showInDock: false,
  },
  {
    key: 'achievements',
    label: 'Achievements',
    sectionId: 'achievements',
    icon: 'trophy',
    group: 'credentials',
    description: 'Awards, talks, and notable engineering honors.',
    priority: 12,
    visible: true,
    showInDock: false,
  },
  {
    key: 'contact',
    label: 'Contact',
    sectionId: 'contact',
    route: '/contact',
    icon: 'mail',
    group: 'connect',
    description: 'Reach out for roles, advisory, or collaborations.',
    priority: 13,
    visible: true,
    showInDock: true,
  },
];

export const DEFAULT_NAVIGATION_CONFIG = {
  navItems: DEFAULT_NAV_ITEMS,
  navStyle: 'island' as NavStyle,
  maxPrimaryItems: 5,
  ctaLabel: 'Contact',
  ctaTarget: '#contact',
  showDotRail: true,
  showCommandPalette: true,
  showProgressRing: true,
};

export const NAV_EVENTS = {
  OPEN_CHATBOT: 'portfolio:open-chatbot',
  OPEN_COMMAND_PALETTE: 'portfolio:open-command-palette',
} as const;

export const NAV_BREAKPOINTS = {
  TABLET_MIN: 768,
  DESKTOP_ISLAND_MIN: 1024,
  DOT_RAIL_MIN: 1280,
} as const;

export const NAV_SCROLL = {
  MORPH_THRESHOLD_PX: 80,
  DIRECTION_DELTA_PX: 6,
  ISLAND_OFFSET_PX: 88,
  ANNOUNCE_THROTTLE_MS: 650,
} as const;

export const COMMAND_PALETTE_RECENT_STORAGE_KEY = 'ag_cmd_recent_v1';
export const MAX_COMMAND_RECENT_ITEMS = 5;
export const MAX_DOCK_ITEMS = 4;
