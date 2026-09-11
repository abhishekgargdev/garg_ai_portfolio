'use client';

import { IslandNav } from '@/components/public/nav';
import type { PublicSettings } from '@/types/settings';

interface PublicNavbarProps {
  settings: PublicSettings;
}

/**
 * Compatibility wrapper delegating PublicNavbar to the Smart Island Navigation system.
 */
export function PublicNavbar({ settings }: PublicNavbarProps) {
  return (
    <IslandNav
      siteName={settings.siteName}
      navigation={settings.navigation}
      activeSections={settings.activeSections}
      publicCalendarEnabled={settings.publicCalendarEnabled ?? true}
    />
  );
}
