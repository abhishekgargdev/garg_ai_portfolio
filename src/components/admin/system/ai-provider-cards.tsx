'use client';

import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import type { AiProviderName } from '@/constants/ai';
import { http } from '@/lib/http';
import type { AiKeyCardDto, AiProviderCardDto } from '@/types/system';

interface AiProviderCardsProps {
  providers: AiProviderCardDto[];
  onRefresh: () => void;
}

interface TestKeyResult {
  ok: boolean;
  latencyMs: number;
  modelName: string;
  preview?: string;
  error?: string;
}

function getHealthBadge(key: AiKeyCardDto) {
  if (key.health === 'healthy') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" /> Healthy
      </Badge>
    );
  }
  if (key.health === 'cooldown') {
    return (
      <Badge variant="warning">
        <Clock className="h-3 w-3" /> Cooling down until {key.cooldownUntilLabel ?? 'soon'}
      </Badge>
    );
  }
  if (key.health === 'failing') {
    return (
      <Badge variant="danger">
        <ShieldAlert className="h-3 w-3" /> Failing
      </Badge>
    );
  }
  return <Badge variant="neutral">Not in env</Badge>;
}

export function AiProviderCards({ providers, onRefresh }: AiProviderCardsProps) {
  const { toast } = useToast();
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [resettingKey, setResettingKey] = useState<string | null>(null);
  const [lastTest, setLastTest] = useState<Record<string, TestKeyResult>>({});

  async function handleTestKey(provider: AiProviderName, keyIndex: number) {
    const slotId = `${provider}:${keyIndex}`;
    setTestingKey(slotId);
    try {
      const res = await http.post<TestKeyResult>(API_ROUTES.ADMIN_AI_TEST_KEY, {
        provider,
        keyIndex,
      });
      if (res.data) {
        setLastTest((prev) => ({ ...prev, [slotId]: res.data! }));
        if (res.data.ok) {
          toast({
            variant: 'success',
            title: `${provider.toUpperCase()} #${keyIndex + 1} healthy`,
            description: `Responded in ${res.data.latencyMs}ms via ${res.data.modelName}`,
          });
        } else {
          toast({
            variant: 'error',
            title: `${provider.toUpperCase()} #${keyIndex + 1} test failed`,
            description: res.data.error ?? 'Provider returned an error.',
          });
        }
      }
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Key test failed',
        description: err instanceof Error ? err.message : 'Unable to test key slot.',
      });
    } finally {
      setTestingKey(null);
    }
  }

  async function handleResetCooldown(provider: AiProviderName, keyIndex: number) {
    const slotId = `${provider}:${keyIndex}`;
    setResettingKey(slotId);
    try {
      await http.post(API_ROUTES.ADMIN_AI_RESET_COOLDOWN, { provider, keyIndex });
      toast({
        variant: 'success',
        title: 'Cooldown reset',
        description: `${provider.toUpperCase()} slot #${keyIndex + 1} returned to active pool.`,
      });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Reset failed',
        description: err instanceof Error ? err.message : 'Could not reset cooldown.',
      });
    } finally {
      setResettingKey(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-muted)]">
          API keys are read strictly from server environment variables. Only the last 4 characters are shown.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {providers.map((provider) => (
          <Card key={provider.provider} className="flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {provider.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] font-mono">
                    {provider.defaultModel}
                  </p>
                </div>
                <Badge variant={provider.configuredKeysCount > 0 ? 'accent' : 'neutral'}>
                  {provider.configuredKeysCount} / {provider.expectedSlots} keys
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Calls today</p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] tabular-numerals">
                    {provider.callsToday}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Success</p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--status-success)] tabular-numerals">
                    {provider.successRate}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Avg latency</p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] tabular-numerals">
                    {provider.avgLatencyMs}ms
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {provider.keys.map((slot) => {
                  const slotId = `${slot.provider}:${slot.keyIndex}`;
                  const probe = lastTest[slotId];
                  return (
                    <div
                      key={slotId}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <KeyRound className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            Key #{slot.keyIndex + 1}
                          </span>
                          <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                            {slot.maskedId}
                          </span>
                        </div>
                        {getHealthBadge(slot)}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-numerals">
                        <span className="inline-flex items-center gap-1">
                          <Activity className="h-3 w-3" /> {slot.callsToday} calls · {slot.successRate}% · {slot.avgLatencyMs}ms
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="xs"
                            variant="secondary"
                            disabled={!slot.configured || testingKey === slotId}
                            isLoading={testingKey === slotId}
                            onClick={() => handleTestKey(slot.provider, slot.keyIndex)}
                          >
                            <Zap className="h-3 w-3" /> Test key
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={!slot.configured || resettingKey === slotId}
                            isLoading={resettingKey === slotId}
                            onClick={() => handleResetCooldown(slot.provider, slot.keyIndex)}
                          >
                            <RefreshCw className="h-3 w-3" /> Reset cooldown
                          </Button>
                        </div>
                      </div>

                      {probe && (
                        <p
                          className={`text-[11px] ${
                            probe.ok ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                          }`}
                        >
                          {probe.ok
                            ? `Probe OK (${probe.latencyMs}ms): "${probe.preview ?? 'OK'}"`
                            : `Probe failed: ${probe.error ?? 'Unknown error'}`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
