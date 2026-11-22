'use client';

import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  FileDown,
  FolderGit2,
  Globe,
  Mail,
  Monitor,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  SectionHeader,
  Select,
} from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { TRACK_EVENT_LABELS, TRACK_EVENT_TYPES } from '@/constants/system';
import { useApi } from '@/hooks/use-api';
import type { DetailedAnalyticsDto } from '@/types/system';
import { AnalyticsSkeleton } from './system-skeletons';

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export function AnalyticsWorkspace() {
  const [preset, setPreset] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const [from, setFrom] = useState(isoDaysAgo(30));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [eventFilter, setEventFilter] = useState('');

  const params = new URLSearchParams({ from, to });
  if (eventFilter) params.set('eventType', eventFilter);
  const url = `${API_ROUTES.ADMIN_ANALYTICS_DETAILED}?${params.toString()}`;
  const exportUrl = `${API_ROUTES.ADMIN_ANALYTICS_EXPORT}?${params.toString()}`;

  const { data, error, isLoading, mutate } = useApi<DetailedAnalyticsDto>(url);

  function applyPreset(next: '7d' | '30d' | '90d') {
    setPreset(next);
    const days = next === '7d' ? 7 : next === '30d' ? 30 : 90;
    setFrom(isoDaysAgo(days));
    setTo(new Date().toISOString().slice(0, 10));
  }

  if (isLoading && !data) return <AnalyticsSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Analytics"
        description={error?.message ?? 'Check connection and retry.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const kpis = [
    { label: 'Page Views', value: data.totals.pageViews, icon: Eye },
    { label: 'Unique Visitors', value: data.totals.uniqueVisitors, icon: Users },
    { label: 'Resume Downloads', value: data.totals.resumeDownloads, icon: FileDown },
    { label: 'Project Opens', value: data.totals.projectOpens, icon: FolderGit2 },
    { label: 'Contact Submits', value: data.totals.contactSubmits, icon: Mail },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Privacy-First Telemetry"
          title="Portfolio Analytics"
          subtitle="Anonymous traffic, referrers, Vercel geo countries, devices, and key conversion events stored in the Track collection."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">
            <ShieldCheck className="h-3.5 w-3.5" /> No PII · Hashed IP · Bot Filtered
          </Badge>
          <a
            href={exportUrl}
            download
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <Download className="h-4 w-4 text-[var(--accent-solid)]" /> Export CSV
          </a>
        </div>
      </div>

      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['7d', '30d', '90d'] as const).map((p) => (
            <Button
              key={p}
              size="sm"
              variant={preset === p ? 'primary' : 'secondary'}
              onClick={() => applyPreset(p)}
            >
              Last {p}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => {
              setPreset('custom');
              setFrom(e.target.value);
            }}
            className="w-40"
          />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <Input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => {
              setPreset('custom');
              setTo(e.target.value);
            }}
            className="w-40"
          />
          <div className="w-44">
            <Select
              aria-label="Filter event type"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              options={[
                { label: 'All events', value: '' },
                ...TRACK_EVENT_TYPES.map((ev) => ({
                  label: TRACK_EVENT_LABELS[ev],
                  value: ev,
                })),
              ]}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{item.label}</span>
                <Icon className="h-4 w-4 text-[var(--accent-solid)]" />
              </div>
              <p className="text-2xl font-bold text-[var(--text-primary)] tabular-numerals">
                {item.value.toLocaleString()}
              </p>
            </Card>
          );
        })}
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Daily Views &amp; Unique Visitors
          </h3>
          <span className="text-xs text-[var(--text-muted)] tabular-numerals">
            {data.from} → {data.to}
          </span>
        </div>
        {data.dailySeries.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="No traffic recorded in this range"
            description="Public portfolio page views and events will appear here automatically."
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="pageViews"
                  stroke="#14B8A6"
                  fill="#14B8A6"
                  fillOpacity={0.2}
                  name="Page Views"
                />
                <Area
                  type="monotone"
                  dataKey="uniqueVisitors"
                  stroke="#0EA5E9"
                  fill="#0EA5E9"
                  fillOpacity={0.18}
                  name="Unique Visitors"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Top Pages</h3>
          {data.topPages.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No page views in this period.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.topPages.map((p) => (
                <div key={p.path} className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-[var(--text-primary)] truncate">{p.path}</span>
                  <span className="tabular-numerals text-[var(--text-secondary)] shrink-0">
                    {p.views} views · {p.uniqueVisitors} unique
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Top Referrers</h3>
          {data.referrers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No referrer data yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.referrers.map((r) => (
                <div key={r.host} className="flex items-center justify-between py-2.5">
                  <span className="text-[var(--text-primary)]">{r.host}</span>
                  <Badge variant="neutral">{r.count}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--accent-solid)]" /> Countries (Vercel Geo Headers)
          </h3>
          {data.countries.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No country telemetry recorded yet.</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.countries} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis
                    type="category"
                    dataKey="country"
                    width={46}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#14B8A6" radius={[0, 4, 4, 0]} name="Visits" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Monitor className="h-4 w-4 text-[var(--accent-solid)]" /> Devices &amp; Key Events
          </h3>
          <div className="space-y-2.5">
            {data.devices.map((d) => (
              <div key={d.device} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="capitalize text-[var(--text-primary)]">{d.device}</span>
                  <span className="tabular-numerals text-[var(--text-muted)]">
                    {d.count} ({d.percentage}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full bg-accent-gradient"
                    style={{ width: `${d.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">Event Breakdown</p>
            <div className="grid grid-cols-2 gap-2">
              {data.eventsBreakdown.map((ev) => (
                <div
                  key={ev.eventType}
                  className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                >
                  <span className="text-[var(--text-secondary)]">{ev.label}</span>
                  <span className="font-semibold text-[var(--text-primary)] tabular-numerals">
                    {ev.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent-solid)]" /> Recent Anonymous Track Events
        </h3>
        {data.recentEvents.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No recent events in this range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-medium">Time</th>
                  <th className="py-2 px-3 font-medium">Event</th>
                  <th className="py-2 px-3 font-medium">Path</th>
                  <th className="py-2 px-3 font-medium">Country</th>
                  <th className="py-2 px-3 font-medium">Device</th>
                  <th className="py-2 px-3 font-medium">Referrer</th>
                  <th className="py-2 pl-3 font-medium">IP Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.recentEvents.slice(0, 25).map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 text-[var(--text-muted)] tabular-numerals whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-3">
                      <Badge variant={ev.eventType === 'page_view' ? 'neutral' : 'accent'}>
                        {ev.eventType}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 font-mono text-[var(--text-primary)]">{ev.path}</td>
                    <td className="py-2 px-3">{ev.country}</td>
                    <td className="py-2 px-3 capitalize">{ev.deviceType}</td>
                    <td className="py-2 px-3 text-[var(--text-muted)]">{ev.referrerHost ?? 'direct'}</td>
                    <td className="py-2 pl-3 font-mono text-[11px] text-[var(--text-muted)]">
                      {ev.ipHash.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
