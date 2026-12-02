'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  Mail,
  Palette,
  Plus,
  Save,
  Send,
  Settings,
  Shield,
  Smartphone,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  SectionHeader,
  Select,
  Switch,
  Tabs,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES, THEME_STORAGE_KEY } from '@/constants/routes';
import type { PortfolioSectionKey } from '@/constants/sections';
import { CRON_JOB_KEYS, CRON_JOB_META, type CronJobKey } from '@/constants/system';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type { SocialLink } from '@/types/settings';
import type { SystemSettingsDto } from '@/types/system';
import { SettingsCalendarPanel } from './settings-calendar-panel';
import { SettingsNavigationPanel } from './settings-navigation-panel';
import { SettingsPwaPanel } from './settings-pwa-panel';
import { SettingsSecurityPanel } from './settings-security-panel';
import { SettingsSkeleton } from './system-skeletons';

export function SettingsWorkspace() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const { data, error, isLoading, mutate } = useApi<SystemSettingsDto>(API_ROUTES.ADMIN_SETTINGS);

  const [activeTab, setActiveTab] = useState(() => {
    const param = searchParams.get('tab');
    if (param === 'calendar' || param === 'navigation' || param === 'pwa') return param;
    return 'general';
  });
  const [siteName, setSiteName] = useState('');
  const [tagline, setTagline] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [availability, setAvailability] = useState('');
  const [socials, setSocials] = useState<SocialLink[]>([]);
  const [sectionOrder, setSectionOrder] = useState<PortfolioSectionKey[]>([]);
  const [sectionVisibility, setSectionVisibility] = useState<Record<PortfolioSectionKey, boolean>>(
    {} as Record<PortfolioSectionKey, boolean>,
  );
  const [themeDefault, setThemeDefault] = useState<'dark' | 'light' | 'system'>('dark');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [sessionDurationDays, setSessionDurationDays] = useState(7);
  const [cronSwitches, setCronSwitches] = useState<Record<CronJobKey, boolean>>(
    {} as Record<CronJobKey, boolean>,
  );
  const [hydrated, setHydrated] = useState(false);

  const [saving, setSaving] = useState(false);
  const [smtpRecipient, setSmtpRecipient] = useState('');
  const [testingSmtp, setTestingSmtp] = useState(false);

  useEffect(() => {
    if (data && !hydrated) {
      setSiteName(data.siteName);
      setTagline(data.tagline);
      setContactEmail(data.contactEmail);
      setAvailability(data.availability);
      setSocials(data.socials);
      setSectionOrder(data.sectionOrder);
      setSectionVisibility(data.sectionVisibility);
      setThemeDefault(data.themeDefault);
      setMaintenanceMode(data.maintenanceMode);
      setMaintenanceMessage(data.maintenanceMessage);
      setSessionDurationDays(data.sessionDurationDays);
      setCronSwitches(data.cronSwitches);
      setSmtpRecipient(data.contactEmail || '');
      setHydrated(true);
    }
  }, [data, hydrated]);

  async function savePartial(payload: Record<string, unknown>, label: string) {
    setSaving(true);
    try {
      await http.put<SystemSettingsDto>(API_ROUTES.ADMIN_SETTINGS, payload);
      if (
        payload.themeDefault === 'dark' ||
        payload.themeDefault === 'light' ||
        payload.themeDefault === 'system'
      ) {
        const resolved =
          payload.themeDefault === 'system'
            ? window.matchMedia('(prefers-color-scheme: light)').matches
              ? 'light'
              : 'dark'
            : payload.themeDefault;
        document.documentElement.setAttribute('data-theme', resolved);
        window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
        window.dispatchEvent(new CustomEvent('portfolio:theme-sync', { detail: resolved }));
      }
      toast({ variant: 'success', title: `${label} saved` });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: `Failed to save ${label.toLowerCase()}`,
        description: err instanceof Error ? err.message : 'Check input values.',
      });
    } finally {
      setSaving(false);
    }
  }

  function moveSection(index: number, direction: -1 | 1) {
    setSectionOrder((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  }

  function addSocial() {
    setSocials((prev) => [
      ...prev,
      { platform: 'github', label: 'GitHub', url: 'https://', visible: true },
    ]);
  }

  function updateSocial<K extends keyof SocialLink>(idx: number, field: K, value: SocialLink[K]) {
    setSocials((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    );
  }

  function removeSocial(idx: number) {
    setSocials((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleTestSmtp() {
    if (!smtpRecipient.trim()) return;
    setTestingSmtp(true);
    try {
      const res = await http.post<{ messageId: string }>(API_ROUTES.ADMIN_SETTINGS_TEST_SMTP, {
        recipientEmail: smtpRecipient.trim(),
      });
      toast({
        variant: 'success',
        title: 'Test email sent',
        description: `SMTP transport accepted message (${res.data?.messageId ?? 'OK'}).`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'SMTP test failed',
        description: err instanceof Error ? err.message : 'Verify SMTP environment credentials.',
      });
    } finally {
      setTestingSmtp(false);
    }
  }

  if (isLoading && !data) return <SettingsSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load System Settings"
        description={error?.message ?? 'Check connection and retry.'}
        onRetry={() => void mutate()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Platform Control"
          title="System Settings"
          subtitle="Manage site identity, section visibility, theme defaults, maintenance mode, TOTP 2FA, active sessions, SMTP diagnostics, and cron kill switches."
        />
        {maintenanceMode && (
          <Badge variant="warning">
            <Wrench className="h-3.5 w-3.5" /> Maintenance Mode Active
          </Badge>
        )}
      </div>

      <Tabs
        layoutGroupId="settings-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'general', label: 'Site & Sections', icon: <Settings className="h-3.5 w-3.5" /> },
          { id: 'navigation', label: 'Navigation', icon: <Compass className="h-3.5 w-3.5" /> },
          { id: 'calendar', label: 'Public Calendar', icon: <CalendarDays className="h-3.5 w-3.5" /> },
          { id: 'theme', label: 'Theme & Maintenance', icon: <Palette className="h-3.5 w-3.5" /> },
          { id: 'security', label: 'Security & Danger Zone', icon: <Shield className="h-3.5 w-3.5" /> },
          { id: 'email', label: 'Email & Environment', icon: <Mail className="h-3.5 w-3.5" /> },
          { id: 'pwa', label: 'PWA & Push', icon: <Smartphone className="h-3.5 w-3.5" /> },
          { id: 'crons', label: 'Cron Kill Switches', icon: <Clock className="h-3.5 w-3.5" /> },
        ]}
      />

      {activeTab === 'navigation' && (
        <SettingsNavigationPanel
          siteName={data.siteName}
          initialConfig={data.navigation}
          saving={saving}
          onSave={(navigation) => savePartial({ navigation }, 'Navigation configuration')}
        />
      )}

      {activeTab === 'calendar' && <SettingsCalendarPanel />}

      {activeTab === 'pwa' && (
        <SettingsPwaPanel
          initialPwa={data.pwa}
          savingPwa={saving}
          onSavePwa={(pwa) => savePartial({ pwa }, 'PWA settings')}
        />
      )}

      {activeTab === 'general' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Site Identity &amp; Social Links
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">Site Name</label>
                <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">Contact Email</label>
                <Input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Tagline</label>
              <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Availability Status
              </label>
              <Input
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="Open to Staff / Senior AI Full-Stack roles"
              />
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Social Links</span>
                <Button size="xs" variant="secondary" onClick={addSocial}>
                  <Plus className="h-3 w-3" /> Add Link
                </Button>
              </div>
              <div className="space-y-2">
                {socials.map((s, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                    <Select
                      aria-label="Social platform"
                      value={s.platform}
                      onChange={(e) =>
                        updateSocial(idx, 'platform', e.target.value as SocialLink['platform'])
                      }
                      className="sm:col-span-3 min-h-9 text-xs"
                      options={[
                        { label: 'GitHub', value: 'github' },
                        { label: 'LinkedIn', value: 'linkedin' },
                        { label: 'Email', value: 'email' },
                        { label: 'X / Twitter', value: 'x' },
                        { label: 'Website', value: 'website' },
                        { label: 'YouTube', value: 'youtube' },
                      ]}
                    />
                    <Input
                      value={s.label}
                      onChange={(e) => updateSocial(idx, 'label', e.target.value)}
                      placeholder="Label"
                      className="sm:col-span-3 min-h-9 text-xs"
                    />
                    <Input
                      value={s.url}
                      onChange={(e) => updateSocial(idx, 'url', e.target.value)}
                      placeholder="https://..."
                      className="sm:col-span-5 min-h-9 text-xs"
                    />
                    <Button
                      size="xs"
                      variant="ghost"
                      className="sm:col-span-1 text-[var(--status-danger)]"
                      aria-label="Remove social link"
                      onClick={() => removeSocial(idx)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <Button
              isLoading={saving}
              onClick={() =>
                void savePartial(
                  { siteName, tagline, contactEmail, availability, socials },
                  'Site settings',
                )
              }
            >
              <Save className="h-4 w-4" /> Save Site Identity
            </Button>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Homepage Section Order &amp; Visibility
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Reorder sections or toggle visibility on the public portfolio.
                </p>
              </div>
              <Button
                size="sm"
                isLoading={saving}
                onClick={() =>
                  void savePartial({ sectionOrder, sectionVisibility }, 'Section layout')
                }
              >
                <Save className="h-3.5 w-3.5" /> Save Layout
              </Button>
            </div>

            <div className="space-y-2">
              {sectionOrder.map((sec, idx) => (
                <div
                  key={sec}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-xs font-mono text-[var(--text-muted)]">
                      {idx + 1}.
                    </span>
                    <span className="text-sm font-medium capitalize text-[var(--text-primary)]">
                      {sec}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={sectionVisibility[sec] !== false}
                      onChange={(checked) =>
                        setSectionVisibility((prev) => ({ ...prev, [sec]: checked }))
                      }
                    />
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label={`Move ${sec} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={idx === sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label={`Move ${sec} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'theme' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Theme Defaults</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Dark-first deep navy (#050A14) with teal-to-sky accents is recommended; visitors can still toggle themes locally.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Default Visitor Theme
              </label>
              <Select
                value={themeDefault}
                onChange={(e) =>
                  setThemeDefault(e.target.value as 'dark' | 'light' | 'system')
                }
                options={[
                  { label: 'Dark (Recommended — Deep Navy)', value: 'dark' },
                  { label: 'Light', value: 'light' },
                  { label: 'Follow OS System Preference', value: 'system' },
                ]}
              />
            </div>
            <Button
              isLoading={saving}
              onClick={() => void savePartial({ themeDefault }, 'Theme default')}
            >
              <Save className="h-4 w-4" /> Save Theme Default
            </Button>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Maintenance Mode
              </h3>
              <Badge variant={maintenanceMode ? 'warning' : 'success'}>
                {maintenanceMode ? 'Public Site Paused' : 'Public Site Live'}
              </Badge>
            </div>
            <Switch
              checked={maintenanceMode}
              onChange={setMaintenanceMode}
              label="Show styled maintenance screen to public visitors"
              description="/admin routes and APIs continue working uninterrupted while maintenance mode is on."
            />
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Public Maintenance Message
              </label>
              <Textarea
                rows={3}
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Scheduled upgrade in progress. Back shortly."
              />
            </div>
            <Button
              variant={maintenanceMode ? 'danger' : 'primary'}
              isLoading={saving}
              onClick={() =>
                void savePartial(
                  { maintenanceMode, maintenanceMessage },
                  'Maintenance mode',
                )
              }
            >
              <Wrench className="h-4 w-4" /> Save Maintenance State
            </Button>
          </Card>
        </div>
      )}

      {activeTab === 'security' && (
        <SettingsSecurityPanel
          settings={data}
          sessionDurationDays={sessionDurationDays}
          onSessionDurationChange={setSessionDurationDays}
          onSaveSessionDuration={() =>
            savePartial({ sessionDurationDays }, 'Session duration')
          }
          savingSessionDuration={saving}
          onRefresh={() => void mutate()}
        />
      )}

      {activeTab === 'email' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  SMTP Email Diagnostics
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Sends a live Nodemailer diagnostic email using the bundled EJS template.
                </p>
              </div>
              <Badge variant={data.smtpConfigured ? 'success' : 'warning'}>
                {data.smtpConfigured ? 'SMTP Configured' : 'SMTP Not Configured'}
              </Badge>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                type="email"
                value={smtpRecipient}
                onChange={(e) => setSmtpRecipient(e.target.value)}
                placeholder="recipient@example.com"
              />
              <Button
                isLoading={testingSmtp}
                disabled={!smtpRecipient.trim()}
                onClick={handleTestSmtp}
                className="shrink-0"
              >
                <Send className="h-4 w-4" /> Test SMTP
              </Button>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Server Environment Readiness
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.environmentChecks.map((check) => (
                <div key={check.key} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{check.label}</p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">{check.key}</p>
                  </div>
                  {check.configured ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" /> Configured
                    </Badge>
                  ) : (
                    <Badge variant="neutral">
                      <XCircle className="h-3 w-3" /> Missing
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'crons' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Scheduled Cron Kill Switches
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Pause or resume any automated cron job immediately without redeploying. Cached in Redis for fast checks.
              </p>
            </div>
            <Button
              isLoading={saving}
              onClick={() => void savePartial({ cronSwitches }, 'Cron switches')}
            >
              <Save className="h-4 w-4" /> Save Cron Switches
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {CRON_JOB_KEYS.map((key) => {
              const meta = CRON_JOB_META[key];
              const enabled = cronSwitches[key] !== false;
              return (
                <div
                  key={key}
                  className="flex items-start justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {meta.label}
                      </p>
                      <Badge variant={enabled ? 'success' : 'warning'}>
                        {enabled ? 'Active' : 'Paused'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{meta.description}</p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {meta.schedule} · {meta.endpoint}
                    </p>
                  </div>
                  <Switch
                    checked={enabled}
                    onChange={(checked) =>
                      setCronSwitches((prev) => ({ ...prev, [key]: checked }))
                    }
                  />
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
