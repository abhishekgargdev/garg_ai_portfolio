'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { DEFAULT_CONTACT_INFO } from '@/constants/contact';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { Button, FormField, Input, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import { sanitizeAdminRedirectPath } from '@/lib/validators/auth';

export default function AdminLoginPage() {
  const toast = useToast();
  const [email, setEmail] = useState<string>(DEFAULT_CONTACT_INFO.email);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await http.post(API_ROUTES.ADMIN_LOGIN, { email, password, rememberMe });
      toast.success('Signed in', 'Welcome back to the admin console.');
      const nextParam =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      const target = sanitizeAdminRedirectPath(nextParam);
      window.location.assign(target);
    } catch (err) {
      toast.error(
        'Sign-in failed',
        err instanceof Error ? err.message : 'Invalid admin credentials.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md space-y-6 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] accent-gradient-bg text-[#050a14]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Admin Sign In
          </h1>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Authenticate to access Abhishek Garg&apos;s protected queries inbox and email tools.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Admin Email" htmlFor="admin-email" required>
            <Input
              id="admin-email"
              type="email"
              required
              disabled={isLoading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>

          <FormField
            label="Password"
            htmlFor="admin-password"
            required
            hint="Uses ADMIN_PASSWORD from server env (in local preview without ADMIN_PASSWORD set, any 4+ character password signs in)."
          >
            <Input
              id="admin-password"
              type="password"
              required
              minLength={4}
              disabled={isLoading}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
            />
          </FormField>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-teal)]"
            />
            <span>Keep session active for 30 days</span>
          </label>

          <Button type="submit" variant="primary" size="md" isLoading={isLoading} className="w-full">
            Sign in to Admin Console
          </Button>
        </form>

        <div className="border-t border-[var(--border-subtle)] pt-4">
          <Link
            href={PUBLIC_ROUTES.HOME}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to portfolio</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
