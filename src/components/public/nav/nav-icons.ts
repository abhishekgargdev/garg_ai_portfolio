import {
  Award,
  Briefcase,
  Calendar,
  Code2,
  Compass,
  FileText,
  FolderKanban,
  GraduationCap,
  Home,
  Layers,
  Mail,
  Quote,
  Sparkles,
  Trophy,
  User,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { NavIconKey } from '@/constants/navigation';

export const NAV_ICON_MAP: Record<NavIconKey, LucideIcon> = {
  user: User,
  compass: Compass,
  sparkles: Sparkles,
  calendar: Calendar,
  briefcase: Briefcase,
  folder: FolderKanban,
  wrench: Wrench,
  quote: Quote,
  'graduation-cap': GraduationCap,
  award: Award,
  trophy: Trophy,
  'file-text': FileText,
  mail: Mail,
  home: Home,
  layers: Layers,
  code: Code2,
};

export function resolveNavIcon(key: NavIconKey | string): LucideIcon {
  return NAV_ICON_MAP[key as NavIconKey] ?? Compass;
}
