'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import { useInstallPrompt, type UseInstallPromptResult } from '@/hooks/use-install-prompt';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { useServiceWorker } from '@/hooks/use-service-worker';
import { flushQueuedContactSubmissions } from '@/lib/pwa/offline-queue';

interface PwaContextValue extends UseInstallPromptResult {
  isOnline: boolean;
  updateAvailable: boolean;
  applyUpdate: () => void;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function usePwa(): PwaContextValue | null {
  return useContext(PwaContext);
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const pathname = usePathname();
  const router = useRouter();
  const { isOnline, wasOffline } = useOnlineStatus();
  const sw = useServiceWorker();
  const install = useInstallPrompt(true);
  const prevOnlineRef = useRef<boolean>(true);

  // Sync dynamic <meta name="theme-color"> with current data-theme (dark/light)
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const syncThemeColor = () => {
      const theme = document.documentElement.getAttribute('data-theme') || 'dark';
      const color = theme === 'light' ? '#F6F8FB' : '#0B1220';
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
      }
      meta.content = color;
    };

    syncThemeColor();
    const observer = new MutationObserver(syncThemeColor);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Announce Back Online + flush queued contact form messages
  useEffect(() => {
    const prev = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!prev && isOnline && wasOffline) {
      toast.success('Back online', 'Connection restored.');
      void flushQueuedContactSubmissions().then((res) => {
        if (res.sent > 0) {
          toast.success(
            'Queued contact sent',
            `${res.sent} offline inquiry ${res.sent === 1 ? 'was' : 'were'} delivered.`,
          );
        }
      });
    }
  }, [isOnline, wasOffline, toast]);

  const value = useMemo<PwaContextValue>(
    () => ({
      ...install,
      isOnline,
      updateAvailable: sw.updateAvailable,
      applyUpdate: sw.applyUpdate,
    }),
    [install, isOnline, sw.applyUpdate, sw.updateAvailable],
  );

  const isAdminRoute = pathname.startsWith('/admin');
  const showStandaloneBack = install.isStandalone && pathname !== '/' && pathname !== '/admin';

  return (
    <PwaContext.Provider value={value}>
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 border-b border-amber-500/40 bg-[#1A1308]/95 px-4 py-2 text-xs font-medium text-amber-200 backdrop-blur"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            You&apos;re offline. Cached pages remain readable and contact messages will queue until
            reconnected.
          </span>
        </div>
      )}

      {/* Standalone Back Navigation helper on nested pages */}
      {showStandaloneBack && (
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="fixed bottom-5 left-4 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-[var(--shadow-sm)] backdrop-blur hover:border-[var(--border-accent)] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      {children}

      {/* Service Worker Update Ready Toast */}
      {sw.updateAvailable && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border-accent)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-elevated)]"
        >
          <RefreshCw className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Update ready
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              A newer version of this app is ready to load.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={sw.applyUpdate}>
            Reload
          </Button>
        </div>
      )}

      {/* Subtle Bottom Install App Banner (Public pages, after 2nd visit or 30s, hidden in standalone) */}
      {!isAdminRoute && install.showBanner && !sw.updateAvailable && (
        <aside
          aria-label="Install application"
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-4 py-3 shadow-[var(--shadow-elevated)] backdrop-blur"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]">
              <Download className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                Install Abhishek Garg Portfolio
              </p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                Faster offline reading and instant home-screen access
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void install.triggerInstall()}
            >
              Install
            </Button>
            <button
              type="button"
              aria-label="Dismiss install banner for 14 days"
              onClick={install.dismissBanner}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      )}

      {/* iOS Safari / Manual Install Instructions Sheet */}
      {install.showIosSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-sheet-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          onClick={() => install.setShowIosSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="pwa-install-sheet-title"
                  className="text-base font-bold text-[var(--text-primary)]"
                >
                  Install App on Your Device
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Add Abhishek Garg&apos;s Portfolio to your home screen for full-screen offline
                  reading.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => install.setShowIosSheet(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
              <li className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <Share className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
                <span>
                  <strong className="text-[var(--text-primary)]">1.</strong> Tap the browser{' '}
                  <strong className="text-[var(--text-primary)]">Share</strong> button (iOS Safari)
                  or the address bar <strong className="text-[var(--text-primary)]">Install</strong>{' '}
                  icon (Chrome / Edge).
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
                <span>
                  <strong className="text-[var(--text-primary)]">2.</strong> Select{' '}
                  <strong className="text-[var(--text-primary)]">Add to Home Screen</strong> or{' '}
                  <strong className="text-[var(--text-primary)]">Install App</strong>, then confirm.
                </span>
              </li>
            </ol>

            <div className="mt-5 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => install.setShowIosSheet(false)}>
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
