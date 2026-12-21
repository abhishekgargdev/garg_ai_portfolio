'use client';

import { useCallback, useEffect, useState } from 'react';
import { flushQueuedContactSubmissions } from '@/lib/pwa/offline-queue';

export interface UseServiceWorkerResult {
  registered: boolean;
  updateAvailable: boolean;
  registration: ServiceWorkerRegistration | null;
  applyUpdate: () => void;
}

/**
 * Tells the active Service Worker to purge all caches (used on admin logout).
 */
export async function clearServiceWorkerCaches(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHES' });
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Non-fatal
  }
}

export function useServiceWorker(): UseServiceWorkerResult {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const isProd = process.env.NODE_ENV === 'production';
    const devEnabled = process.env.NEXT_PUBLIC_ENABLE_SW_DEV === 'true';
    if (!isProd && !devEnabled) {
      return;
    }

    let refreshing = false;

    const onControllerChange = () => {
      if (refreshing || window.location.pathname.startsWith('/admin')) return;
      refreshing = true;
      window.location.reload();
    };

    const onMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'FLUSH_OFFLINE_QUEUE') {
        void flushQueuedContactSubmissions();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.addEventListener('message', onMessage);

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        setRegistration(reg);
        if (reg.waiting && navigator.serviceWorker.controller) {
          setUpdateAvailable(true);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch(() => {
        // Ignore registration errors in restricted preview frames
      });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (registration?.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, [registration]);

  return {
    registered: Boolean(registration),
    updateAvailable,
    registration,
    applyUpdate,
  };
}
