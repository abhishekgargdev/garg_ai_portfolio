'use client';

import { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
    hcaptcha?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export interface ContactCaptchaWidgetProps {
  onTokenChange: (token: string) => void;
  resetSignal: number;
}

const CAPTCHA_SCRIPTS = {
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  hcaptcha: 'https://js.hcaptcha.com/1/api.js?render=explicit',
} as const;

/**
 * Optional Cloudflare Turnstile or hCaptcha verification widget.
 * Renders nothing when NEXT_PUBLIC_CAPTCHA_PROVIDER is unset/"none" or site key is blank.
 */
export function ContactCaptchaWidget({
  onTokenChange,
  resetSignal,
}: ContactCaptchaWidgetProps) {
  const provider = process.env.NEXT_PUBLIC_CAPTCHA_PROVIDER ?? 'none';
  const siteKey = process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY ?? '';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbackRef = useRef(onTokenChange);

  useEffect(() => {
    callbackRef.current = onTokenChange;
  }, [onTokenChange]);

  const isEnabled =
    (provider === 'turnstile' || provider === 'hcaptcha') && siteKey.trim().length > 0;

  useEffect(() => {
    if (!isEnabled || !containerRef.current) return;
    const activeProvider = provider as 'turnstile' | 'hcaptcha';
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || widgetIdRef.current) return;
      if (activeProvider === 'turnstile' && window.turnstile) {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'auto',
          callback: (token) => callbackRef.current(token),
          'expired-callback': () => callbackRef.current(''),
          'error-callback': () => callbackRef.current(''),
        });
      } else if (activeProvider === 'hcaptcha' && window.hcaptcha) {
        widgetIdRef.current = window.hcaptcha.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => callbackRef.current(token),
          'expired-callback': () => callbackRef.current(''),
          'error-callback': () => callbackRef.current(''),
        });
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[data-captcha-provider="${activeProvider}"]`,
    );

    if (
      (activeProvider === 'turnstile' && window.turnstile) ||
      (activeProvider === 'hcaptcha' && window.hcaptcha)
    ) {
      mountWidget();
    } else if (existingScript) {
      existingScript.addEventListener('load', mountWidget, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = CAPTCHA_SCRIPTS[activeProvider];
      script.async = true;
      script.defer = true;
      script.dataset.captchaProvider = activeProvider;
      script.addEventListener('load', mountWidget, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current) {
        if (activeProvider === 'turnstile' && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
        } else if (activeProvider === 'hcaptcha' && window.hcaptcha) {
          window.hcaptcha.remove(widgetIdRef.current);
        }
        widgetIdRef.current = null;
      }
    };
  }, [isEnabled, provider, siteKey]);

  useEffect(() => {
    if (!isEnabled || !widgetIdRef.current || resetSignal === 0) return;
    if (provider === 'turnstile' && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    } else if (provider === 'hcaptcha' && window.hcaptcha) {
      window.hcaptcha.reset(widgetIdRef.current);
    }
    callbackRef.current('');
  }, [isEnabled, provider, resetSignal]);

  if (!isEnabled) return null;

  return (
    <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
        Spam protection verification
      </div>
      <div ref={containerRef} />
    </div>
  );
}
