export const JOURNEY_MILESTONE_TYPES = [
  'learning',
  'job',
  'promotion',
  'project',
  'achievement',
  'personal',
] as const;

export type JourneyMilestoneType = (typeof JOURNEY_MILESTONE_TYPES)[number];

export interface JourneyMilestoneMeta {
  label: string;
  /** Semantic color classes for the milestone icon badge and timeline node accent */
  badgeClass: string;
  dotClass: string;
  ringClass: string;
}

export const JOURNEY_MILESTONE_META: Record<JourneyMilestoneType, JourneyMilestoneMeta> = {
  learning: {
    label: 'Learning',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    dotClass: 'bg-sky-400',
    ringClass: 'ring-sky-400/35',
  },
  job: {
    label: 'Role',
    badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    dotClass: 'bg-teal-400',
    ringClass: 'ring-teal-400/35',
  },
  promotion: {
    label: 'Promotion',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    dotClass: 'bg-emerald-400',
    ringClass: 'ring-emerald-400/35',
  },
  project: {
    label: 'Project',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    dotClass: 'bg-cyan-400',
    ringClass: 'ring-cyan-400/35',
  },
  achievement: {
    label: 'Achievement',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    dotClass: 'bg-amber-400',
    ringClass: 'ring-amber-400/35',
  },
  personal: {
    label: 'Personal',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    dotClass: 'bg-indigo-400',
    ringClass: 'ring-indigo-400/35',
  },
};

export const JOURNEY_SECTION_COPY = {
  eyebrow: 'Career Story',
  title: 'The Journey So Far',
  subtitle:
    'Key transitions, architecture milestones, and inflection points from early foundations to leading AI-enabled full-stack systems.',
} as const;
