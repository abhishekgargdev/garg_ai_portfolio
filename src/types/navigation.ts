import type { z } from 'zod';
import type { NavGroup, NavIconKey, NavStyle } from '@/constants/navigation';
import type {
  navItemSchema,
  navigationConfigSchema,
  updateNavigationConfigSchema,
} from '@/lib/validators/navigation';

export type { NavGroup, NavIconKey, NavStyle };
export type NavItemConfig = z.infer<typeof navItemSchema>;
export type NavigationConfig = z.infer<typeof navigationConfigSchema>;
export type UpdateNavigationConfigInput = z.infer<typeof updateNavigationConfigSchema>;

export interface ResolvedNavItem extends NavItemConfig {
  /** Resolved href for navigation (e.g. '#projects' on home or '/#projects' / '/activity') */
  href: string;
}

export type CommandItemCategory = 'recent' | 'section' | 'project' | 'article' | 'action';

export interface CommandPaletteItem {
  id: string;
  label: string;
  description: string;
  category: CommandItemCategory;
  icon: NavIconKey;
  keywords: string[];
  href?: string;
  sectionId?: string;
  actionId?: 'download-resume' | 'open-chatbot' | 'toggle-theme' | 'contact' | 'install-app';
}

export interface PublicSearchIndexDto {
  projects: Array<{
    id: string;
    slug: string;
    title: string;
    summary: string;
    tags: string[];
  }>;
  articles: Array<{
    id: string;
    slug: string;
    title: string;
    summary: string;
    tags: string[];
  }>;
}
