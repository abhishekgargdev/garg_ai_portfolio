'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/components/ui';
import type { AdminChatInsightsResponse } from '@/types/chatbot';

export interface ChatInsightsChartsProps {
  insights: AdminChatInsightsResponse;
}

const CHART_COLORS = [
  'var(--accent-teal)',
  'var(--accent-sky)',
  'var(--status-success)',
  'var(--status-warning)',
  'var(--status-danger)',
  'var(--text-muted)',
];

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

export function ChatInsightsCharts({ insights }: ChatInsightsChartsProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Conversations & queries per day */}
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Conversations per Day
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Daily chat volume vs. inquiries generated
            </p>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={insights.conversationsPerDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis
                dataKey="date"
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickFormatter={(v: string) => v.slice(5)}
              />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
              <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
              <Area
                type="monotone"
                dataKey="count"
                name="Conversations"
                stroke="var(--accent-teal)"
                fill="var(--accent-teal)"
                fillOpacity={0.18}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="queries"
                name="Queries"
                stroke="var(--accent-sky)"
                fill="var(--accent-sky)"
                fillOpacity={0.15}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Top AI-clustered topics */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Top Topics Asked
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            AI-clustered themes across visitor questions
          </p>
        </div>
        <div className="h-64 w-full">
          {insights.topTopics.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
              No topic data in this period yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={insights.topTopics}
                layout="vertical"
                margin={{ left: 8, right: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={130}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                />
                <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Chats" fill="var(--accent-sky)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Busiest hours (UTC) */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Busiest Hours (UTC)
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            When visitors most frequently engage the assistant
          </p>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={insights.busiestHours}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis
                dataKey="hour"
                interval={3}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
              <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Chats" fill="var(--accent-teal)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Device split + Provider usage */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Device Split &amp; AI Providers
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Visitor device distribution and LLM provider fallback breakdown
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={insights.deviceSplit}
                  dataKey="count"
                  nameKey="device"
                  innerRadius={42}
                  outerRadius={72}
                  paddingAngle={3}
                >
                  {insights.deviceSplit.map((entry, index) => (
                    <Cell
                      key={entry.device}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Provider Usage
            </div>
            {insights.providerUsage.length === 0 ? (
              <p className="text-[var(--text-muted)]">No assistant calls recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {insights.providerUsage.map((p) => (
                  <div
                    key={p.provider}
                    className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-2"
                  >
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">{p.provider}</div>
                      <div className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {p.avgLatencyMs}ms avg · {p.fallbacks} fallback(s)
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums text-[var(--accent-solid)]">
                      {p.calls}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
