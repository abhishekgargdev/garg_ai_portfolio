'use client';

import { useEffect, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { ERROR_CODES } from '@/constants/errors';
import { apiClient, type HttpClientError } from '@/lib/http';
import {
  loginSchema,
  sanitizeAdminRedirectPath,
  type LoginFormValues,
} from '@/lib/validators/auth';
import { useMutation } from '@/hooks/use-api';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import {
  Button,
  FormField,
  Input,
  ThemeToggle,
  useToast,
} from '@/components/ui';

export interface LoginFormCardProps {
  initialEmail: string;
  initialTwoFactorEnabled: boolean;
  initialNeedsBootstrap: boolean;
}

interface LoginResponseData {
  authenticated: boolean;
  email: string;
  rememberMe: boolean;
  bootstrapped?: boolean;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function extractNumberDetail(
  details: HttpClientError['details'],
  key: string,
): number | null {
  if (!details || Array.isArray(details)) return null;
  const raw = details[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

/**
 * Glassmorphic sign-in card with Zod validation, show/hide password toggle,
 * Caps Lock warning, 30-day Remember Me option, shake animation on failure,
 * lockout countdown timer, and conditional 6-digit TOTP field.
 */
export function LoginFormCard({
  initialEmail,
  initialTwoFactorEnabled,
  initialNeedsBootstrap,
}: LoginFormCardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const reducedMotion = usePrefersReducedMotion();

  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [showTotp, setShowTotp] = useState(initialTwoFactorEnabled && !initialNeedsBootstrap);
  const [needsBootstrap] = useState(initialNeedsBootstrap);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: initialEmail,
      password: '',
      rememberMe: false,
      totpCode: '',
      mode: initialNeedsBootstrap ? 'claim' : 'login',
    },
  });

  const rememberMeChecked = Boolean(watch('rememberMe'));

  // Tick down active lockout timer every second
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          setErrorMessage(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const { trigger: submitLogin, isLoading } = useMutation<LoginResponseData, LoginFormValues>(
    (payload) => apiClient.post<LoginResponseData>(API_ROUTES.AUTH_LOGIN, payload),
    {
      silentError: true,
      onSuccess: (data) => {
        toast({
          variant: 'success',
          title: data.bootstrapped ? 'Admin password configured' : 'Welcome back',
          description: data.rememberMe
            ? 'Signed in for 30 days.'
            : 'Signed in to the admin console.',
        });

        const safeNext = sanitizeAdminRedirectPath(searchParams.get('next'));
        router.replace(safeNext);
        router.refresh();
      },
      onError: (err) => {
        setShakeKey((prev) => prev + 1);

        if (err.code === ERROR_CODES.TOTP_REQUIRED) {
          setShowTotp(true);
          setErrorMessage(err.message);
          window.setTimeout(() => setFocus('totpCode'), 60);
          return;
        }

        if (err.code === ERROR_CODES.RATE_LIMITED || err.status === 429) {
          const retrySeconds = extractNumberDetail(err.details, 'retryAfterSeconds') ?? 900;
          setLockoutSeconds(retrySeconds);
          setErrorMessage(err.message);
          toast({
            variant: 'error',
            title: 'Sign-in temporarily locked',
            description: err.message,
          });
          return;
        }

        setErrorMessage(err.message || 'Invalid credentials');
        toast({
          variant: 'error',
          title: 'Authentication failed',
          description: err.message || 'Invalid credentials',
        });
      },
    },
  );

  const isLockedOut = lockoutSeconds > 0;
  const isFormDisabled = isLoading || isLockedOut;

  const handlePasswordKeyEvent = (event: KeyboardEvent<HTMLInputElement>) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'));
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (isLockedOut) return;
    setErrorMessage(null);
    await submitLogin({
      ...values,
      totpCode: values.totpCode?.trim() || undefined,
      mode: needsBootstrap ? 'claim' : 'login',
    });
  });

  return (
    <section className="relative flex min-h-screen w-full flex-col justify-between px-5 py-6 sm:px-8 lg:w-1/2 lg:px-12 xl:w-[48%] xl:px-16">
      {/* Top navigation row */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          href={PUBLIC_ROUTES.HOME}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-md)] px-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to portfolio</span>
        </Link>
        <ThemeToggle />
      </div>

      {/* Centered glass authentication card */}
      <div className="mx-auto my-auto w-full max-w-md py-8">
        {/* Compact mobile brand mark (desktop shows left panel) */}
        <div className="mb-6 flex items-center gap-3 lg:hidden">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-accent-gradient text-xs font-bold text-[var(--text-inverse)]">
            AG
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Abhishek Garg</p>
            <p className="text-xs text-[var(--text-muted)]">Portfolio Admin</p>
          </div>
        </div>

        <motion.div
          key={shakeKey}
          initial={false}
          animate={
            shakeKey > 0 && !reducedMotion
              ? { x: [0, -10, 10, -7, 7, -3, 3, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.42, ease: 'easeInOut' }}
          className="surface-glass rounded-[var(--radius-xl)] border border-[var(--border-strong)] p-6 shadow-[var(--shadow-lg)] sm:p-8"
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                {needsBootstrap ? 'Initialize Admin Access' : 'Admin Sign In'}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {needsBootstrap
                  ? 'Set your initial administrator password for this environment.'
                  : 'Enter your administrator credentials to continue.'}
              </p>
            </div>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-solid)]"
              aria-hidden="true"
            >
              {needsBootstrap ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
            </span>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <FormField
              label="Email Address"
              htmlFor="admin-login-email"
              required
              error={errors.email?.message}
            >
              <Input
                id="admin-login-email"
                type="email"
                autoComplete="email"
                placeholder="admin@abhishekgarg.dev"
                disabled={isFormDisabled}
                hasError={Boolean(errors.email)}
                leftAdornment={<Mail className="h-4 w-4" aria-hidden="true" />}
                {...register('email')}
              />
            </FormField>

            <FormField
              label={needsBootstrap ? 'Choose Admin Password' : 'Password'}
              htmlFor="admin-login-password"
              required
              error={errors.password?.message}
              hint={
                needsBootstrap
                  ? 'Configure ADMIN_PASSWORD_HASH in environment secrets for production.'
                  : undefined
              }
            >
              <Input
                id="admin-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                placeholder="Enter your password"
                disabled={isFormDisabled}
                hasError={Boolean(errors.password)}
                leftAdornment={<Lock className="h-4 w-4" aria-hidden="true" />}
                onKeyDown={handlePasswordKeyEvent}
                onKeyUp={handlePasswordKeyEvent}
                className="pr-12"
                rightAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={isFormDisabled}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] disabled:pointer-events-none disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
                {...register('password')}
              />
            </FormField>

            {/* Live Caps Lock Warning */}
            <AnimatePresence initial={false}>
              {capsLockOn && (
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  role="status"
                  aria-live="polite"
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] px-3 py-2 text-xs font-medium text-[var(--status-warning)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Caps Lock is on</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Optional 6-digit TOTP input (only appears if 2FA is enabled) */}
            <AnimatePresence initial={false}>
              {showTotp && !needsBootstrap && (
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <FormField
                    label="Authenticator Code (2FA)"
                    htmlFor="admin-login-totp"
                    required
                    error={errors.totpCode?.message}
                    hint="Enter the 6-digit verification code from your authenticator app."
                  >
                    <Input
                      id="admin-login-totp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      disabled={isFormDisabled}
                      hasError={Boolean(errors.totpCode)}
                      className="text-center font-mono tracking-[0.35em] tabular-nums"
                      {...register('totpCode', {
                        onChange: (event) => {
                          const digits = String(event.target.value).replace(/\D/g, '').slice(0, 6);
                          setValue('totpCode', digits, { shouldValidate: true });
                        },
                      })}
                    />
                  </FormField>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Remember me checkbox (30-day session extension) */}
            <div className="pt-0.5">
              <label
                htmlFor="admin-login-remember"
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-3 select-none"
              >
                <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                  <input
                    id="admin-login-remember"
                    type="checkbox"
                    disabled={isFormDisabled}
                    className="peer sr-only"
                    {...register('rememberMe')}
                  />
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] transition-colors peer-checked:border-[var(--accent-solid)] peer-checked:bg-[var(--accent-solid)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent-solid)] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg-canvas)] peer-disabled:opacity-50"
                  >
                    {rememberMeChecked && (
                      <Check className="h-3.5 w-3.5 text-[var(--text-inverse)]" strokeWidth={2.75} />
                    )}
                  </span>
                </span>
                <span className="text-sm text-[var(--text-secondary)]">
                  Remember me for 30 days
                </span>
              </label>
            </div>

            {/* Lockout countdown banner or generic authentication error */}
            <AnimatePresence initial={false} mode="wait">
              {isLockedOut ? (
                <motion.div
                  key="lockout-alert"
                  initial={reducedMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-3.5 py-3 text-xs text-[var(--status-danger)]"
                >
                  <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">Too many failed sign-in attempts</p>
                    <p className="tabular-nums opacity-90">
                      Sign-in unlocks in {formatCountdown(lockoutSeconds)}.
                    </p>
                  </div>
                </motion.div>
              ) : errorMessage ? (
                <motion.p
                  key="auth-error"
                  initial={reducedMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-danger)]"
                >
                  {errorMessage}
                </motion.p>
              ) : null}
            </AnimatePresence>

            {/* Animated Submit Button */}
            <motion.div
              whileTap={reducedMotion || isFormDisabled ? undefined : { scale: 0.99 }}
              className="pt-1"
            >
              <Button
                type="submit"
                size="lg"
                isLoading={isLoading}
                disabled={isLockedOut}
                className="w-full"
              >
                {isLockedOut
                  ? `Locked (${formatCountdown(lockoutSeconds)})`
                  : needsBootstrap
                    ? 'Set Password & Enter Console'
                    : 'Sign In'}
              </Button>
            </motion.div>
          </form>
        </motion.div>
      </div>

      {/* Subtle footer note (intentionally no signup or forgot-password link) */}
      <p className="mx-auto w-full max-w-md text-center text-xs text-[var(--text-muted)]">
        Authorized owner access only. Credential rotation is managed via environment configuration.
      </p>
    </section>
  );
}
