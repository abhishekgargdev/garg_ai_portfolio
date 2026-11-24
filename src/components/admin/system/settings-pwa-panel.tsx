'use client';

import { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Moon,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { usePwa } from '@/components/pwa';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Switch,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import {
  PUSH_EVENT_LABELS,
  PUSH_EVENT_TYPES,
  type PushEventType,
} from '@/constants/push';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type { PushSubscriptionDto, SendPushResult } from '@/types/push';
import type { PwaSettingsConfig } from '@/types/system';

interface PushOverviewResponse {
  configured: boolean;
  vapidPublicKey: string;
  subscriptions: PushSubscriptionDto[];
}

export interface SettingsPwaPanelProps {
  initialPwa: PwaSettingsConfig;
  savingPwa: boolean;
  onSavePwa: (pwa: PwaSettingsConfig) => Promise<void>;
}

function endpointMatchesDto(
  sub: Pick<PushSubscriptionDto, 'endpointHost' | 'endpointSuffix'>,
  endpoint: string | null,
): boolean {
  if (!endpoint) return false;
  try {
    const parsed = new URL(endpoint);
    return parsed.hostname === sub.endpointHost && endpoint.endsWith(sub.endpointSuffix);
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectBrowserDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Admin Browser';
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : 'Linux';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${os} · ${browser}`;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, '0')}:00`,
}));

export function SettingsPwaPanel({
  initialPwa,
  savingPwa,
  onSavePwa,
}: SettingsPwaPanelProps) {
  const { toast } = useToast();
  const pwa = usePwa();
  const pushApi = useApi<PushOverviewResponse>(API_ROUTES.ADMIN_PUSH);

  const [pwaForm, setPwaForm] = useState<PwaSettingsConfig>(initialPwa);
  const [deviceLabel, setDeviceLabel] = useState('Admin Browser');
  const [pushSupported, setPushSupported] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    'unsupported',
  );
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [testingPushId, setTestingPushId] = useState<string | null>(null);
  const [busySubId, setBusySubId] = useState<string | null>(null);

  useEffect(() => {
    setPwaForm(initialPwa);
  }, [initialPwa]);

  useEffect(() => {
    setDeviceLabel(detectBrowserDeviceLabel());
    const supported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    setPushSupported(supported);
    if (supported) {
      setPermissionState(Notification.permission);
      void navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setCurrentEndpoint(sub?.endpoint ?? null))
        .catch(() => setCurrentEndpoint(null));
    }
  }, []);

  const configured = pushApi.data?.configured ?? false;
  const vapidPublicKey = pushApi.data?.vapidPublicKey ?? '';
  const subscriptions = pushApi.data?.subscriptions ?? [];

  async function handleSubscribeCurrentDevice() {
    if (!pushSupported) {
      toast({
        variant: 'error',
        title: 'Web Push unavailable',
        description: 'This browser or context does not support Web Push notifications.',
      });
      return;
    }
    if (!configured || !vapidPublicKey) {
      toast({
        variant: 'error',
        title: 'VAPID keys missing',
        description: 'Run npx tsx scripts/generate-vapid-keys.ts and configure env vars first.',
      });
      return;
    }

    setSubscribing(true);
    try {
      const perm = await Notification.requestPermission();
      setPermissionState(perm);
      if (perm !== 'granted') {
        toast({
          variant: 'warning',
          title: 'Notification permission denied',
          description: 'Allow notifications in your browser settings to enable Admin push alerts.',
        });
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Browser returned an incomplete push subscription payload.');
      }

      await http.post<PushSubscriptionDto>(API_ROUTES.ADMIN_PUSH_SUBSCRIBE, {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        deviceLabel: deviceLabel.trim() || detectBrowserDeviceLabel(),
      });

      setCurrentEndpoint(json.endpoint);
      await pushApi.mutate();
      toast({
        variant: 'success',
        title: 'Device subscribed to Admin Push',
        description: 'Encrypted subscription stored. You can customize event toggles below.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to subscribe device',
        description: err instanceof Error ? err.message : 'Check service worker registration.',
      });
    } finally {
      setSubscribing(false);
    }
  }

  async function handleUnsubscribeCurrentDevice() {
    setSubscribing(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        const match = subscriptions.find((item) => endpointMatchesDto(item, endpoint));
        if (match) {
          await http.delete(API_ROUTES.ADMIN_PUSH_ITEM(match.id));
        }
      }
      setCurrentEndpoint(null);
      await pushApi.mutate();
      toast({ variant: 'info', title: 'Push disabled on this device' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to unsubscribe',
        description: err instanceof Error ? err.message : 'Try removing the device below.',
      });
    } finally {
      setSubscribing(false);
    }
  }

  async function handleSendTestPush(subscriptionId?: string) {
    setTestingPushId(subscriptionId ?? 'all');
    try {
      const res = await http.post<SendPushResult>(API_ROUTES.ADMIN_PUSH_TEST, {
        subscriptionId,
      });
      const delivered = res.data?.delivered ?? 0;
      toast({
        variant: delivered > 0 ? 'success' : 'warning',
        title: delivered > 0 ? 'Test push delivered' : 'No active devices delivered',
        description: `Attempted ${res.data?.attempted ?? 0}, delivered ${delivered}.`,
      });
      await pushApi.mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Test push failed',
        description: err instanceof Error ? err.message : 'Verify VAPID configuration.',
      });
    } finally {
      setTestingPushId(null);
    }
  }

  async function handlePatchSubscription(
    id: string,
    patch: {
      enabled?: boolean;
      preferences?: Partial<Record<PushEventType, boolean>>;
      quietHours?: Partial<PushSubscriptionDto['quietHours']>;
    },
  ) {
    setBusySubId(id);
    try {
      await http.patch<PushSubscriptionDto>(API_ROUTES.ADMIN_PUSH_ITEM(id), patch);
      await pushApi.mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not update subscription',
        description: err instanceof Error ? err.message : 'Retry shortly.',
      });
    } finally {
      setBusySubId(null);
    }
  }

  async function handleDeleteSubscription(id: string) {
    setBusySubId(id);
    try {
      await http.delete(API_ROUTES.ADMIN_PUSH_ITEM(id));
      await pushApi.mutate();
      toast({ variant: 'info', title: 'Push device removed' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not remove device',
        description: err instanceof Error ? err.message : 'Retry shortly.',
      });
    } finally {
      setBusySubId(null);
    }
  }

  const currentDeviceSubscribed = Boolean(
    currentEndpoint && subscriptions.some((s) => endpointMatchesDto(s, currentEndpoint)),
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Card 1: PWA Manifest & Install Behavior */}
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Progressive Web App Manifest
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Controls public install metadata and offline copy. Admin routes always bypass SW caching.
              </p>
            </div>
            <Badge variant="accent">
              <ShieldCheck className="h-3 w-3" /> Zero-Cache Admin SW
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">App Name</label>
              <Input
                value={pwaForm.appName}
                onChange={(e) => setPwaForm((prev) => ({ ...prev, appName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Short Name</label>
              <Input
                value={pwaForm.shortName}
                onChange={(e) => setPwaForm((prev) => ({ ...prev, shortName: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Theme Color (Hex)
              </label>
              <div className="flex items-center gap-2">
                <span
                  className="h-9 w-9 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]"
                  style={{ backgroundColor: pwaForm.themeColor }}
                />
                <Input
                  value={pwaForm.themeColor}
                  onChange={(e) => setPwaForm((prev) => ({ ...prev, themeColor: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Background Color (Hex)
              </label>
              <div className="flex items-center gap-2">
                <span
                  className="h-9 w-9 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]"
                  style={{ backgroundColor: pwaForm.backgroundColor }}
                />
                <Input
                  value={pwaForm.backgroundColor}
                  onChange={(e) =>
                    setPwaForm((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          <Switch
            checked={pwaForm.installBannerEnabled}
            onChange={(checked) =>
              setPwaForm((prev) => ({ ...prev, installBannerEnabled: checked }))
            }
            label="Show subtle public install banner"
            description="Appears on public pages after 2nd visit or 30 seconds; dismisses for 14 days."
          />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Offline Fallback Message
            </label>
            <Textarea
              rows={2}
              value={pwaForm.offlineMessage}
              onChange={(e) =>
                setPwaForm((prev) => ({ ...prev, offlineMessage: e.target.value }))
              }
            />
          </div>

          <Button isLoading={savingPwa} onClick={() => void onSavePwa(pwaForm)}>
            <Save className="h-4 w-4" /> Save PWA Settings
          </Button>
        </Card>

        {/* Card 2: Admin Console Install & Push Device Enrollment */}
        <Card className="space-y-5">
          <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Install Admin Console App
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Uses the separate Admin manifest (/admin/manifest.webmanifest) with dedicated icon &amp; app badge.
                </p>
              </div>
              <Badge variant={pwa?.isStandalone ? 'success' : 'neutral'}>
                {pwa?.isStandalone ? 'Installed (Standalone)' : 'Browser Tab'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!pwa?.isStandalone && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void pwa?.triggerInstall()}
                >
                  <Download className="h-3.5 w-3.5" /> Install Admin Console
                </Button>
              )}
              {pwa?.updateAvailable && (
                <Button size="sm" variant="primary" onClick={pwa.applyUpdate}>
                  <RefreshCw className="h-3.5 w-3.5" /> Apply Service Worker Update
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Admin Web Push Notifications
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Privacy-safe alerts (never exposes visitor emails, message bodies, or tokens on lock screens).
                </p>
              </div>
              <Badge variant={configured ? 'success' : 'warning'}>
                {configured ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> VAPID Ready
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" /> VAPID Not Set
                  </>
                )}
              </Badge>
            </div>

            {!configured && (
              <div className="rounded-[var(--radius-md)] border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Generate VAPID keys with{' '}
                <code className="font-mono text-amber-100">
                  npx tsx scripts/generate-vapid-keys.ts
                </code>{' '}
                and set <code className="font-mono">NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>,{' '}
                <code className="font-mono">VAPID_PRIVATE_KEY</code>, and{' '}
                <code className="font-mono">VAPID_SUBJECT</code> in your environment.
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <Input
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="Device label (e.g. MacBook Chrome)"
                  aria-label="Current device label"
                />
              </div>
              <div className="flex gap-2 sm:col-span-5">
                {currentDeviceSubscribed ? (
                  <Button
                    variant="secondary"
                    isLoading={subscribing}
                    onClick={() => void handleUnsubscribeCurrentDevice()}
                    className="w-full"
                  >
                    <BellOff className="h-4 w-4" /> Disable Here
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    isLoading={subscribing}
                    disabled={!configured || !pushSupported}
                    onClick={() => void handleSubscribeCurrentDevice()}
                    className="w-full"
                  >
                    <Bell className="h-4 w-4" /> Enable Push
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                Browser permission:{' '}
                <strong className="capitalize text-[var(--text-secondary)]">
                  {permissionState}
                </strong>
              </span>
              <Button
                size="xs"
                variant="secondary"
                disabled={!configured || subscriptions.length === 0}
                isLoading={testingPushId === 'all'}
                onClick={() => void handleSendTestPush()}
              >
                <Send className="h-3 w-3" /> Send Test Push to All Devices
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* Card 3: Subscribed Devices, Event Toggles & Quiet Hours */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Subscribed Admin Devices ({subscriptions.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Subscriptions are encrypted at rest with AES-256-GCM. Stale 404/410 endpoints are purged automatically.
            </p>
          </div>
        </div>

        {subscriptions.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            No devices are subscribed to Admin Web Push yet. Click &ldquo;Enable Push&rdquo; above on any device you want notified.
          </div>
        ) : (
          <div className="space-y-4">
            {subscriptions.map((sub) => {
              const isCurrent = endpointMatchesDto(sub, currentEndpoint);
              const isBusy = busySubId === sub.id;
              return (
                <div
                  key={sub.id}
                  className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-teal)]">
                        <Smartphone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            {sub.deviceLabel}
                          </p>
                          {isCurrent && <Badge variant="accent">This Device</Badge>}
                          <Badge variant={sub.enabled ? 'success' : 'warning'}>
                            {sub.enabled ? 'Active' : 'Paused'}
                          </Badge>
                          {sub.failureCount > 0 && (
                            <Badge variant="danger">{sub.failureCount} failures</Badge>
                          )}
                        </div>
                        <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          Host: {sub.endpointHost}
                          {sub.lastSuccessAt
                            ? ` · Last delivered ${new Date(sub.lastSuccessAt).toLocaleString()}`
                            : ''}
                        </p>
                        {sub.lastError && (
                          <p className="mt-1 text-[11px] text-rose-400">
                            Last error: {sub.lastError}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Switch
                        checked={sub.enabled}
                        disabled={isBusy}
                        onChange={(checked) =>
                          void handlePatchSubscription(sub.id, { enabled: checked })
                        }
                      />
                      <Button
                        size="xs"
                        variant="secondary"
                        isLoading={testingPushId === sub.id}
                        disabled={!configured}
                        onClick={() => void handleSendTestPush(sub.id)}
                      >
                        <Send className="h-3 w-3" /> Test
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-[var(--status-danger)]"
                        disabled={isBusy}
                        onClick={() => void handleDeleteSubscription(sub.id)}
                        aria-label={`Remove ${sub.deviceLabel}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Per-Event Toggles */}
                  <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3 md:grid-cols-2">
                    {PUSH_EVENT_TYPES.map((eventKey) => {
                      const meta = PUSH_EVENT_LABELS[eventKey];
                      return (
                        <div
                          key={eventKey}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--text-primary)]">
                              {meta.label}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {meta.description}
                            </p>
                          </div>
                          <Switch
                            checked={sub.preferences[eventKey] !== false}
                            disabled={isBusy}
                            onChange={(checked) =>
                              void handlePatchSubscription(sub.id, {
                                preferences: { [eventKey]: checked },
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Quiet Hours */}
                  <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    <div className="flex items-center gap-2 font-medium text-[var(--text-secondary)]">
                      <Moon className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                      <span>Quiet Hours</span>
                    </div>
                    <Switch
                      checked={sub.quietHours.enabled}
                      disabled={isBusy}
                      onChange={(checked) =>
                        void handlePatchSubscription(sub.id, {
                          quietHours: { enabled: checked },
                        })
                      }
                    />
                    <Select
                      aria-label="Quiet hours start"
                      value={String(sub.quietHours.startHour)}
                      disabled={isBusy || !sub.quietHours.enabled}
                      onChange={(e) =>
                        void handlePatchSubscription(sub.id, {
                          quietHours: { startHour: Number(e.target.value) },
                        })
                      }
                      options={HOUR_OPTIONS}
                      className="w-28 min-h-8 text-xs"
                    />
                    <span className="text-[var(--text-muted)]">to</span>
                    <Select
                      aria-label="Quiet hours end"
                      value={String(sub.quietHours.endHour)}
                      disabled={isBusy || !sub.quietHours.enabled}
                      onChange={(e) =>
                        void handlePatchSubscription(sub.id, {
                          quietHours: { endHour: Number(e.target.value) },
                        })
                      }
                      options={HOUR_OPTIONS}
                      className="w-28 min-h-8 text-xs"
                    />
                    <Input
                      key={`${sub.id}-${sub.quietHours.timezone}`}
                      aria-label="Quiet hours timezone"
                      defaultValue={sub.quietHours.timezone}
                      disabled={isBusy || !sub.quietHours.enabled}
                      onBlur={(e) => {
                        const nextTz = e.target.value.trim() || 'Asia/Kolkata';
                        if (nextTz !== sub.quietHours.timezone) {
                          void handlePatchSubscription(sub.id, {
                            quietHours: { timezone: nextTz },
                          });
                        }
                      }}
                      className="w-40 min-h-8 text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
