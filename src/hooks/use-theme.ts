'use client';

import { useCallback, useEffect, useState } from 'react';
import { THEME_STORAGE_KEY } from '@/constants/routes';

export type ThemeMode = 'dark' | 'light';

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>('dark');

  useEffect(() => {
    const syncFromDom = () => {
      const current = document.documentElement.getAttribute('data-theme');
      if (current === 'light' || current === 'dark') {
        setTheme(current);
        return;
      }
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') {
        document.documentElement.setAttribute('data-theme', stored);
        setTheme(stored);
      }
    };

    syncFromDom();
    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent<ThemeMode>).detail;
      if (detail === 'light' || detail === 'dark') {
        setTheme(detail);
      }
    };
    window.addEventListener('portfolio:theme-sync', handleSync);
    return () => window.removeEventListener('portfolio:theme-sync', handleSync);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent<ThemeMode>('portfolio:theme-sync', { detail: next }));
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
