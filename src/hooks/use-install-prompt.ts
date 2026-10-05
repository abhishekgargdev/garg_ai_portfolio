'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_ROUTES } from '@/constants/routes';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'ag_pwa_install_dismissed_until';
const VISIT_COUNT_KEY = 'ag_pwa_visit_count';
const DISMISS_DAYS = 14;
const DELAY_MS = 30_000;

export interface UseInstallPromptResult {
  isStandalone: boolean;
  isIosSafari: boolean;
  canPromptNatively: boolean;
  canShowInstallAction: boolean;
  showBanner: boolean;
  showIosSheet: boolean;
  setShowIosSheet: (open: boolean) => void;
  dismissBanner: () => void;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'ios-guide' | 'unavailable'>;
}

function trackPwaInstalled(): void {
  try {
    void fetch(API_ROUTES.PUBLIC_TRACK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'pwa_installed',
        path: typeof window !== 'undefined' ? window.location.pathname : '/',
      }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry
  }
}

export function useInstallPrompt(bannerEnabled = true): UseInstallPromptResult {
  const [deferredEvent, setDeferredEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [eligibleByEngagement, setEligibleByEngagement] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showIosSheet, setShowIosSheet] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standaloneMatch =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standaloneMatch);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    setIsIosSafari(isIos && isSafari && !standaloneMatch);

    // Check 14-day dismissal
    try {
      const dismissedUntil = Number(window.localStorage.getItem(DISMISS_STORAGE_KEY) || '0');
      if (dismissedUntil > Date.now()) {
        setDismissed(true);
      }

      const visits = Number(window.localStorage.getItem(VISIT_COUNT_KEY) || '0') + 1;
      window.localStorage.setItem(VISIT_COUNT_KEY, String(visits));
      if (visits >= 2) {
        setEligibleByEngagement(true);
      }
    } catch {
      // Storage unavailable
    }

    const timer = window.setTimeout(() => {
      setEligibleByEngagement(true);
    }, DELAY_MS);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredEvent(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredEvent(null);
      setIsStandalone(true);
      trackPwaInstalled();
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
    try {
      const until = Date.now() + DISMISS_DAYS * 86_400_000;
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(until));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) return 'unavailable' as const;

    if (deferredEvent) {
      await deferredEvent.prompt();
      const choice = await deferredEvent.userChoice;
      setDeferredEvent(null);
      if (choice.outcome === 'accepted') {
        dismissBanner();
        return 'accepted' as const;
      }
      return 'dismissed' as const;
    }

    if (isIosSafari) {
      setShowIosSheet(true);
      return 'ios-guide' as const;
    }

    // Even on desktop browsers where beforeinstallprompt hasn't fired yet, show manual guide
    setShowIosSheet(true);
    return 'ios-guide' as const;
  }, [deferredEvent, dismissBanner, isIosSafari, isStandalone]);

  const canPromptNatively = Boolean(deferredEvent);
  const canShowInstallAction = !isStandalone;
  const showBanner =
    bannerEnabled &&
    !isStandalone &&
    !dismissed &&
    eligibleByEngagement &&
    (canPromptNatively || isIosSafari);

  return {
    isStandalone,
    isIosSafari,
    canPromptNatively,
    canShowInstallAction,
    showBanner,
    showIosSheet,
    setShowIosSheet,
    dismissBanner,
    triggerInstall,
  };
}
