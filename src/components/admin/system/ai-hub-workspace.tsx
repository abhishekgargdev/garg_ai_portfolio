'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bot,
  FileCode2,
  ListFilter,
  Save,
  Sliders,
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
  Modal,
  SectionHeader,
  Select,
  Tabs,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { AI_PROVIDERS, AI_TASKS, type AiProviderName, type AiTaskType } from '@/constants/ai';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type { AiHubOverviewDto, AiTaskConfigItem, AiUsageLogDto } from '@/types/system';
import { AiPromptPlayground } from './ai-prompt-playground';
import { AiProviderCards } from './ai-provider-cards';
import { AiHubSkeleton } from './system-skeletons';

export function AiHubWorkspace() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('providers');
  const [logProvider, setLogProvider] = useState('');
  const [logTask, setLogTask] = useState('');
  const [logStatus, setLogStatus] = useState('');
  const [selectedErrorLog, setSelectedErrorLog] = useState<AiUsageLogDto | null>(null);

  const queryParams = new URLSearchParams();
  if (logProvider) queryParams.set('provider', logProvider);
  if (logTask) queryParams.set('task', logTask);
  if (logStatus) queryParams.set('status', logStatus);
  const url = `${API_ROUTES.ADMIN_AI}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;

  const { data, error, isLoading, mutate } = useApi<AiHubOverviewDto>(url);

  const [draftConfigs, setDraftConfigs] = useState<Record<AiTaskType, AiTaskConfigItem> | null>(null);
  const [cooldownMinutes, setCooldownMinutes] = useState(5);
  const [savingRouting, setSavingRouting] = useState(false);

  useEffect(() => {
    if (data && !draftConfigs) {
      setDraftConfigs(data.taskConfigs);
      setCooldownMinutes(data.cooldownMinutes);
    }
  }, [data, draftConfigs]);

  function moveProvider(task: AiTaskType, index: number, direction: -1 | 1) {
    setDraftConfigs((prev) => {
      if (!prev) return prev;
      const list = [...prev[task].providers];
      const target = index + direction;
      if (target < 0 || target >= list.length) return prev;
      const tmp = list[index];
      list[index] = list[target];
      list[target] = tmp;
      return { ...prev, [task]: { ...prev[task], providers: list } };
    });
  }

  function updateTaskField<K extends keyof AiTaskConfigItem>(
    task: AiTaskType,
    field: K,
    value: AiTaskConfigItem[K],
  ) {
    setDraftConfigs((prev) => {
      if (!prev) return prev;
      return { ...prev, [task]: { ...prev[task], [field]: value } };
    });
  }

  async function handleSaveRouting() {
    if (!draftConfigs) return;
    setSavingRouting(true);
    try {
      await http.put(API_ROUTES.ADMIN_AI_ROUTING, {
        tasks: draftConfigs,
        cooldownMinutes,
      });
      toast({
        variant: 'success',
        title: 'AI routing saved',
        description: 'Task provider order, model overrides, and Redis routing cache updated.',
      });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to save routing',
        description: err instanceof Error ? err.message : 'Check routing values and retry.',
      });
    } finally {
      setSavingRouting(false);
    }
  }

  if (isLoading && !data) return <AiHubSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load AI Hub"
        description={error?.message ?? 'Check your admin session and try again.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const effectiveConfigs = draftConfigs ?? data.taskConfigs;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="AI Orchestration"
        title="AI Hub"
        subtitle="Monitor multi-provider key pools, tune per-task fallback routing, manage versioned prompts, and audit token usage."
      />

      <Tabs
        layoutGroupId="ai-hub-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'providers', label: 'Provider Key Pools', icon: <Bot className="h-3.5 w-3.5" /> },
          { id: 'routing', label: 'Task Routing', icon: <Sliders className="h-3.5 w-3.5" /> },
          { id: 'prompts', label: 'Prompt Library & Playground', icon: <FileCode2 className="h-3.5 w-3.5" /> },
          { id: 'usage', label: 'Usage & Logs', icon: <BarChart3 className="h-3.5 w-3.5" />, badge: data.logs.length },
        ]}
      />

      {activeTab === 'providers' && (
        <AiProviderCards providers={data.providers} onRefresh={() => void mutate()} />
      )}

      {activeTab === 'routing' && (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Per-Task Provider Routing &amp; Parameters
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Saved in Settings and cached in Redis. Requests automatically fall back across providers in order.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span>Cooldown (min)</span>
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={cooldownMinutes}
                  onChange={(e) => setCooldownMinutes(Number(e.target.value) || 5)}
                  className="w-20 min-h-9"
                />
              </label>
              <Button onClick={handleSaveRouting} isLoading={savingRouting}>
                <Save className="h-4 w-4" /> Save Routing
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2.5 pr-3 font-medium">Task</th>
                  <th className="py-2.5 px-3 font-medium">Provider Priority Order</th>
                  <th className="py-2.5 px-3 font-medium">Model Override</th>
                  <th className="py-2.5 px-3 font-medium w-28">Temperature</th>
                  <th className="py-2.5 pl-3 font-medium w-32">Max Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {AI_TASKS.map((task) => {
                  const cfg = effectiveConfigs[task];
                  return (
                    <tr key={task} className="align-middle">
                      <td className="py-3 pr-3 font-mono font-medium text-[var(--text-primary)]">
                        {task}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cfg.providers.map((prov: AiProviderName, idx: number) => (
                            <div
                              key={prov}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
                            >
                              <span className="font-medium capitalize text-[var(--text-primary)]">
                                {idx + 1}. {prov}
                              </span>
                              <button
                                type="button"
                                aria-label={`Move ${prov} earlier for ${task}`}
                                disabled={idx === 0}
                                onClick={() => moveProvider(task, idx, -1)}
                                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${prov} later for ${task}`}
                                disabled={idx === cfg.providers.length - 1}
                                onClick={() => moveProvider(task, idx, 1)}
                                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <Input
                          value={cfg.modelOverride}
                          onChange={(e) => updateTaskField(task, 'modelOverride', e.target.value)}
                          placeholder="Default provider model"
                          className="min-h-9 text-xs font-mono"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <Input
                          type="number"
                          step={0.05}
                          min={0}
                          max={2}
                          value={cfg.temperature}
                          onChange={(e) =>
                            updateTaskField(task, 'temperature', Number(e.target.value))
                          }
                          className="min-h-9 text-xs tabular-numerals"
                        />
                      </td>
                      <td className="py-3 pl-3">
                        <Input
                          type="number"
                          step={100}
                          min={100}
                          max={32000}
                          value={cfg.maxTokens}
                          onChange={(e) =>
                            updateTaskField(task, 'maxTokens', Number(e.target.value))
                          }
                          className="min-h-9 text-xs tabular-numerals"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'prompts' && (
        <AiPromptPlayground prompts={data.prompts} onRefresh={() => void mutate()} />
      )}

      {activeTab === 'usage' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Daily AI Requests &amp; Tokens (14d)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyUsage}>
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
                      dataKey="calls"
                      stroke="#14B8A6"
                      fill="#14B8A6"
                      fillOpacity={0.2}
                      name="Calls"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Provider Latency &amp; Volume
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.providerUsage}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="provider" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="calls" fill="#0EA5E9" radius={[4, 4, 0, 0]} name="Calls" />
                    <Bar dataKey="avgLatencyMs" fill="#14B8A6" radius={[4, 4, 0, 0]} name="Avg ms" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ListFilter className="h-4 w-4 text-[var(--accent-solid)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Recent AI Invocation Logs
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-36">
                  <Select
                    aria-label="Filter by provider"
                    value={logProvider}
                    onChange={(e) => setLogProvider(e.target.value)}
                    options={[
                      { label: 'All providers', value: '' },
                      ...AI_PROVIDERS.map((p) => ({ label: p, value: p })),
                    ]}
                  />
                </div>
                <div className="w-40">
                  <Select
                    aria-label="Filter by task"
                    value={logTask}
                    onChange={(e) => setLogTask(e.target.value)}
                    options={[
                      { label: 'All tasks', value: '' },
                      ...AI_TASKS.map((t) => ({ label: t, value: t })),
                    ]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    aria-label="Filter by status"
                    value={logStatus}
                    onChange={(e) => setLogStatus(e.target.value)}
                    options={[
                      { label: 'All statuses', value: '' },
                      { label: 'Success only', value: 'success' },
                      { label: 'Errors only', value: 'error' },
                    ]}
                  />
                </div>
              </div>
            </div>

            {data.logs.length === 0 ? (
              <EmptyState
                icon={<Bot className="h-5 w-5" />}
                title="No AI logs match your filters"
                description="Run a key test or playground request to populate telemetry."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2 pr-3 font-medium">Time</th>
                      <th className="py-2 px-3 font-medium">Task</th>
                      <th className="py-2 px-3 font-medium">Provider / Key</th>
                      <th className="py-2 px-3 font-medium">Model</th>
                      <th className="py-2 px-3 font-medium">Latency</th>
                      <th className="py-2 px-3 font-medium">Tokens</th>
                      <th className="py-2 pl-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.logs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 text-[var(--text-muted)] tabular-numerals whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[var(--text-primary)]">{log.task}</td>
                        <td className="py-2.5 px-3">
                          <span className="capitalize font-medium text-[var(--text-primary)]">
                            {log.provider}
                          </span>{' '}
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {log.maskedKeyId}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-secondary)]">
                          {log.modelName}
                        </td>
                        <td className="py-2.5 px-3 tabular-numerals">{log.latencyMs}ms</td>
                        <td className="py-2.5 px-3 tabular-numerals">{log.tokens}</td>
                        <td className="py-2.5 pl-3">
                          {log.success ? (
                            <Badge variant="success">Success</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedErrorLog(log)}
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Badge variant="danger">
                                <AlertCircle className="h-3 w-3" /> Error (inspect)
                              </Badge>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(selectedErrorLog)}
        onClose={() => setSelectedErrorLog(null)}
        title="AI Invocation Error Details"
        description={
          selectedErrorLog
            ? `${selectedErrorLog.provider} · ${selectedErrorLog.modelName} · ${new Date(selectedErrorLog.createdAt).toLocaleString()}`
            : undefined
        }
      >
        {selectedErrorLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] bg-[var(--bg-elevated)] p-3">
              <div>
                <span className="text-[var(--text-muted)]">Task:</span>{' '}
                <span className="font-mono text-[var(--text-primary)]">{selectedErrorLog.task}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Key Slot:</span>{' '}
                <span className="font-mono text-[var(--text-primary)]">{selectedErrorLog.maskedKeyId}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Latency:</span>{' '}
                <span className="tabular-numerals">{selectedErrorLog.latencyMs}ms</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Tokens:</span>{' '}
                <span className="tabular-numerals">{selectedErrorLog.tokens}</span>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3 font-mono text-[11px] text-[var(--status-danger)] whitespace-pre-wrap">
              {selectedErrorLog.error ?? 'No error detail recorded.'}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
