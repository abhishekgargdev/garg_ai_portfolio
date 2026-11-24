'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  LogOut,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, Input, Select } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { SESSION_DURATION_OPTIONS } from '@/constants/system';
import { http } from '@/lib/http';
import type { DangerZoneActionInput, SystemSettingsDto } from '@/types/system';

interface SettingsSecurityPanelProps {
  settings: SystemSettingsDto;
  sessionDurationDays: number;
  onSessionDurationChange: (days: number) => void;
  onSaveSessionDuration: () => Promise<void>;
  savingSessionDuration: boolean;
  onRefresh: () => void;
}

interface TwoFactorSetupPayload {
  qrDataUrl: string;
  manualKey: string;
  otpauthUrl: string;
}

const DANGER_ACTIONS: Array<{
  action: DangerZoneActionInput['action'];
  title: string;
  description: string;
  phrase: string;
}> = [
  {
    action: 'flush_cache',
    title: 'Flush Redis Caches',
    description: 'Evicts public settings, home payload, profile, maintenance state, and AI routing cache keys.',
    phrase: 'FLUSH CACHE',
  },
  {
    action: 'reset_ai_cooldowns',
    title: 'Reset All AI Key Cooldowns',
    description: 'Clears Redis cooldown and failing-key markers across Gemini, NVIDIA, and Grok pools.',
    phrase: 'RESET AI',
  },
  {
    action: 'clear_analytics',
    title: 'Purge Analytics Track Collection',
    description: 'Permanently deletes all anonymous page view and conversion event records from Track.',
    phrase: 'CLEAR ANALYTICS',
  },
];

export function SettingsSecurityPanel({
  settings,
  sessionDurationDays,
  onSessionDurationChange,
  onSaveSessionDuration,
  savingSessionDuration,
  onRefresh,
}: SettingsSecurityPanelProps) {
  const { toast } = useToast();

  const [twoFaSetup, setTwoFaSetup] = useState<TwoFactorSetupPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const [dangerTarget, setDangerTarget] = useState<(typeof DANGER_ACTIONS)[number] | null>(null);
  const [dangerConfirmInput, setDangerConfirmInput] = useState('');
  const [runningDanger, setRunningDanger] = useState(false);

  async function handleStart2Fa() {
    setTwoFaBusy(true);
    try {
      const res = await http.post<TwoFactorSetupPayload>(API_ROUTES.ADMIN_SETTINGS_2FA, {
        action: 'setup',
      });
      if (res.data) {
        setTwoFaSetup(res.data);
        setTotpCode('');
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not generate 2FA QR',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    } finally {
      setTwoFaBusy(false);
    }
  }

  async function handleVerify2Fa() {
    setTwoFaBusy(true);
    try {
      await http.post(API_ROUTES.ADMIN_SETTINGS_2FA, {
        action: 'verify',
        code: totpCode.trim(),
      });
      setTwoFaSetup(null);
      setTotpCode('');
      toast({
        variant: 'success',
        title: 'Two-factor authentication enabled',
        description: 'Future admin logins will require a 6-digit authenticator code.',
      });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Verification failed',
        description: err instanceof Error ? err.message : 'Invalid 6-digit code.',
      });
    } finally {
      setTwoFaBusy(false);
    }
  }

  async function handleDisable2Fa() {
    setTwoFaBusy(true);
    try {
      await http.post(API_ROUTES.ADMIN_SETTINGS_2FA, {
        action: 'disable',
        code: totpCode.trim(),
      });
      setTotpCode('');
      toast({ variant: 'success', title: '2FA disabled' });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not disable 2FA',
        description: err instanceof Error ? err.message : 'Enter your current 6-digit code.',
      });
    } finally {
      setTwoFaBusy(false);
    }
  }

  async function handleRevokeAllSessions() {
    setRevokingSessions(true);
    try {
      await http.delete(API_ROUTES.ADMIN_SETTINGS_SESSIONS);
      setLogoutAllOpen(false);
      toast({
        variant: 'success',
        title: 'All admin sessions revoked',
        description: 'Session version rotated. Sign in again to start a fresh session.',
      });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Session revocation failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    } finally {
      setRevokingSessions(false);
    }
  }

  async function handleRunDanger() {
    if (!dangerTarget) return;
    setRunningDanger(true);
    try {
      const res = await http.post<{ summary: string }>(API_ROUTES.ADMIN_SETTINGS_DANGER, {
        action: dangerTarget.action,
        confirmationText: dangerConfirmInput.trim(),
      });
      toast({
        variant: 'success',
        title: dangerTarget.title,
        description: res.data?.summary ?? 'Action completed.',
      });
      setDangerTarget(null);
      setDangerConfirmInput('');
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Danger action rejected',
        description: err instanceof Error ? err.message : 'Check confirmation phrase.',
      });
    } finally {
      setRunningDanger(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--accent-solid)]" /> Two-Factor Authentication (TOTP)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                QR codes are rendered locally on the server so TOTP secrets never leave your infrastructure.
              </p>
            </div>
            <Badge variant={settings.twoFactorEnabled ? 'success' : 'neutral'}>
              {settings.twoFactorEnabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>

          {!settings.twoFactorEnabled ? (
            <>
              {!twoFaSetup ? (
                <Button isLoading={twoFaBusy} onClick={handleStart2Fa}>
                  <QrCode className="h-4 w-4" /> Generate 2FA QR Code
                </Button>
              ) : (
                <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex flex-col items-center gap-4 sm:flex-row">
                    <Image
                      src={twoFaSetup.qrDataUrl}
                      alt="Scan with authenticator app"
                      width={176}
                      height={176}
                      referrerPolicy="no-referrer"
                      className="h-44 w-44 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-white p-2"
                    />
                    <div className="space-y-2 text-xs">
                      <p className="font-semibold text-[var(--text-primary)]">
                        1. Scan QR in Google Authenticator / 1Password
                      </p>
                      <p className="text-[var(--text-muted)]">Or enter manual key:</p>
                      <code className="block rounded bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--accent-solid)] break-all">
                        {twoFaSetup.manualKey}
                      </code>
                      <p className="text-[var(--text-muted)]">
                        2. Enter the 6-digit code below to confirm activation.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      inputMode="numeric"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-36 font-mono tracking-widest"
                    />
                    <Button
                      isLoading={twoFaBusy}
                      disabled={totpCode.length !== 6}
                      onClick={handleVerify2Fa}
                    >
                      <ShieldCheck className="h-4 w-4" /> Verify &amp; Enable 2FA
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setTwoFaSetup(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">
                Enter your current 6-digit authenticator code to disable TOTP 2FA.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="w-36 font-mono tracking-widest"
                />
                <Button
                  variant="danger"
                  isLoading={twoFaBusy}
                  disabled={totpCode.length !== 6}
                  onClick={handleDisable2Fa}
                >
                  <ShieldOff className="h-4 w-4" /> Disable 2FA
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Session Policy &amp; Active Sessions
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Session Version <span className="font-mono">v{settings.sessionVersion}</span>. Rotating immediately invalidates all cookies.
              </p>
            </div>
            <Button size="sm" variant="danger" onClick={() => setLogoutAllOpen(true)}>
              <LogOut className="h-3.5 w-3.5" /> Log out everywhere
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-52 space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Default Session Length
              </label>
              <Select
                value={String(sessionDurationDays)}
                onChange={(e) => onSessionDurationChange(Number(e.target.value))}
                options={SESSION_DURATION_OPTIONS.map((d) => ({
                  label: `${d} day${d === 1 ? '' : 's'}`,
                  value: String(d),
                }))}
              />
            </div>
            <Button
              variant="secondary"
              isLoading={savingSessionDuration}
              onClick={() => void onSaveSessionDuration()}
            >
              Save Duration
            </Button>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Active Sessions ({settings.activeSessions.length})
            </p>
            {settings.activeSessions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Current session active.</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {settings.activeSessions.map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[var(--text-primary)] truncate">
                          {s.email}
                        </span>
                        {s.current && <Badge variant="accent">This device</Badge>}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        IP {s.ipHash.slice(0, 10)}… · {s.userAgent.slice(0, 48)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-numerals">
                      exp {new Date(s.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card className="border-[var(--status-danger)]/40 space-y-4">
        <div className="flex items-center gap-2 text-[var(--status-danger)]">
          <AlertTriangle className="h-4 w-4" />
          <h3 className="text-base font-semibold">Danger Zone</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {DANGER_ACTIONS.map((item) => (
            <div
              key={item.action}
              className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)]/40 p-3.5"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                <p className="text-xs text-[var(--text-secondary)]">{item.description}</p>
              </div>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  setDangerTarget(item);
                  setDangerConfirmInput('');
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> {item.title}
              </Button>
            </div>
          ))}
        </div>

        {dangerTarget && (
          <div className="rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--bg-surface)] p-4 space-y-3">
            <p className="text-xs text-[var(--text-primary)]">
              Type <code className="font-mono font-semibold text-[var(--status-danger)]">{dangerTarget.phrase}</code> to confirm <strong>{dangerTarget.title}</strong>:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={dangerConfirmInput}
                onChange={(e) => setDangerConfirmInput(e.target.value)}
                placeholder={dangerTarget.phrase}
                className="max-w-xs font-mono"
              />
              <Button
                variant="danger"
                isLoading={runningDanger}
                disabled={dangerConfirmInput.trim().toUpperCase() !== dangerTarget.phrase}
                onClick={handleRunDanger}
              >
                Confirm Action
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDangerTarget(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        onConfirm={handleRevokeAllSessions}
        title="Log out all admin sessions?"
        description="This increments the server session version and invalidates every existing admin cookie across all browsers and devices."
        confirmLabel="Log out everywhere"
        isDanger
        isLoading={revokingSessions}
      />
    </div>
  );
}
