import {
  Award,
  BookOpen,
  Briefcase,
  Compass,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { JOURNEY_MILESTONE_META, type JourneyMilestoneType } from '@/constants/journey';
import { cn } from '@/lib/utils';

const MILESTONE_ICONS: Record<JourneyMilestoneType, typeof Briefcase> = {
  learning: BookOpen,
  job: Briefcase,
  promotion: TrendingUp,
  project: Layers,
  achievement: Award,
  personal: Compass,
};

interface MilestoneBadgeProps {
  type: JourneyMilestoneType;
  className?: string;
}

/**
 * Colored icon badge identifying a Journey milestone category without adding pill clutter.
 */
export function MilestoneBadge({ type, className }: MilestoneBadgeProps) {
  const meta = JOURNEY_MILESTONE_META[type];
  const Icon = MILESTONE_ICONS[type];

  return (
    <span
      title={meta.label}
      aria-label={`Milestone type: ${meta.label}`}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border',
        meta.badgeClass,
        className,
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}
