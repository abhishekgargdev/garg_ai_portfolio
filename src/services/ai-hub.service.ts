import { getEnv } from '@/config/env';
import { AI_PROVIDERS, AI_TASKS, type AiProviderName, type AiTaskType } from '@/constants/ai';
import { AI_PROVIDER_EXPECTED_KEY_SLOTS, DEFAULT_AI_TASK_CONFIGS } from '@/constants/system';
import {
  getKeyPoolSnapshot,
  resetKeyCooldown,
} from '@/lib/ai/keyPool';
import {
  generate,
  invalidateAiRoutingCache,
  testSpecificProviderKey,
} from '@/lib/ai/router';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { systemRepository } from '@/repositories/system.repository';
import type {
  AiHubOverviewDto,
  AiPlaygroundInput,
  AiPromptRevertInput,
  AiPromptUpdateInput,
  AiProviderCardDto,
  AiRoutingUpdateInput,
  AiUsageLogDto,
  PromptTemplateDto,
} from '@/types/system';

interface AuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const PROVIDER_META: Record<AiProviderName, { label: string }> = {
  gemini: { label: 'Google Gemini' },
  nvidia: { label: 'NVIDIA NIM' },
  grok: { label: 'xAI Grok' },
};

export const aiHubService = {
  async getOverview(filters?: {
    provider?: string;
    task?: string;
    status?: string;
  }): Promise<AiHubOverviewDto> {
    const env = getEnv();
    const [settings, prompts, keyStats, dailyUsage, rawLogs] = await Promise.all([
      systemRepository.getSettings(),
      systemRepository.listPromptTemplates(),
      systemRepository.getAiTodayKeyStats(),
      systemRepository.getAiDailyChart(14),
      systemRepository.listAiUsageLogs({
        provider: filters?.provider,
        task: filters?.task,
        status: filters?.status,
        limit: 80,
      }),
    ]);

    const statsByMaskedKey = new Map(
      keyStats.map((row) => [`${row.provider}:${row.maskedKeyId}`, row]),
    );

    const defaultModels: Record<AiProviderName, string> = {
      gemini: env.GEMINI_MODEL || 'gemini-4-hydrogen',
      nvidia: env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct',
      grok: env.GROK_MODEL || 'grok-2-latest',
    };

    const providers: AiProviderCardDto[] = await Promise.all(
      AI_PROVIDERS.map(async (provider) => {
        const expectedSlots = AI_PROVIDER_EXPECTED_KEY_SLOTS[provider];
        const slots = await getKeyPoolSnapshot(provider, expectedSlots);
        const keys = slots.map((slot) => {
          const stat = statsByMaskedKey.get(`${provider}:${slot.maskedId}`);
          const callsToday = stat?.callsToday ?? 0;
          const successRate =
            callsToday > 0
              ? Math.round(((stat?.successCalls ?? 0) / callsToday) * 100)
              : 100;
          return {
            ...slot,
            callsToday,
            successRate,
            avgLatencyMs: stat?.avgLatencyMs ?? 0,
          };
        });

        const totalCalls = keys.reduce((acc, k) => acc + k.callsToday, 0);
        const weightedSuccess = keys.reduce(
          (acc, k) => acc + k.callsToday * k.successRate,
          0,
        );
        const weightedLatency = keys.reduce(
          (acc, k) => acc + k.callsToday * k.avgLatencyMs,
          0,
        );

        return {
          provider,
          label: PROVIDER_META[provider].label,
          defaultModel: defaultModels[provider],
          configuredKeysCount: keys.filter((k) => k.configured).length,
          expectedSlots,
          keys,
          callsToday: totalCalls,
          successRate: totalCalls > 0 ? Math.round(weightedSuccess / totalCalls) : 100,
          avgLatencyMs: totalCalls > 0 ? Math.round(weightedLatency / totalCalls) : 0,
        };
      }),
    );

    const taskConfigs = { ...DEFAULT_AI_TASK_CONFIGS };
    for (const task of AI_TASKS) {
      if (settings.aiTaskConfigs?.[task]) {
        taskConfigs[task] = {
          ...DEFAULT_AI_TASK_CONFIGS[task],
          ...settings.aiTaskConfigs[task],
        };
      }
    }

    const logs: AiUsageLogDto[] = rawLogs.map((doc) => ({
      id: String(doc._id),
      task: doc.task,
      provider: doc.provider,
      maskedKeyId: doc.maskedKeyId,
      modelName: doc.modelName,
      success: Boolean(doc.success),
      latencyMs: Number(doc.latencyMs ?? 0),
      tokens: Number(doc.tokens ?? 0),
      error: doc.error ?? null,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    }));

    const providerUsage = AI_PROVIDERS.map((provider) => {
      const matching = logs.filter((l) => l.provider === provider);
      const calls = matching.length;
      const successes = matching.filter((l) => l.success).length;
      const avgLatencyMs =
        calls > 0
          ? Math.round(matching.reduce((sum, l) => sum + l.latencyMs, 0) / calls)
          : 0;
      const tokens = matching.reduce((sum, l) => sum + l.tokens, 0);
      return {
        provider,
        calls,
        successRate: calls > 0 ? Math.round((successes / calls) * 100) : 100,
        avgLatencyMs,
        tokens,
      };
    });

    return {
      providers,
      cooldownMinutes: settings.aiCooldownMinutes ?? 5,
      taskConfigs,
      prompts,
      dailyUsage,
      providerUsage,
      logs,
    };
  },

  async testKey(provider: AiProviderName, keyIndex: number) {
    return testSpecificProviderKey(provider, keyIndex);
  },

  async resetCooldown(provider: AiProviderName, keyIndex: number, actor: AuditActor) {
    await resetKeyCooldown(provider, keyIndex);
    await auditLogRepository.record({
      action: 'ai.key.reset',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'ai_key',
      entityId: `${provider}#${keyIndex + 1}`,
      after: { provider, keyIndex, state: 'healthy' },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Reset cooldown for ${provider} slot #${keyIndex + 1}`,
    });
    return { provider, keyIndex, reset: true };
  },

  async updateRouting(input: AiRoutingUpdateInput, actor: AuditActor) {
    const current = await systemRepository.getSettings();
    const legacyRouting = {} as Record<AiTaskType, AiProviderName[]>;
    const normalizedTasks = { ...DEFAULT_AI_TASK_CONFIGS };
    for (const task of AI_TASKS) {
      const incoming = input.tasks[task];
      if (incoming) {
        normalizedTasks[task] = incoming;
      }
      legacyRouting[task] = normalizedTasks[task].providers;
    }

    const updated = await systemRepository.updateSettings({
      aiRouting: legacyRouting,
      aiTaskConfigs: normalizedTasks,
      ...(typeof input.cooldownMinutes === 'number'
        ? { aiCooldownMinutes: input.cooldownMinutes }
        : {}),
    });

    await invalidateAiRoutingCache();

    await auditLogRepository.record({
      action: 'ai.routing.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'ai_routing',
      entityId: 'global',
      before: {
        cooldownMinutes: current.aiCooldownMinutes,
        aiTaskConfigs: current.aiTaskConfigs,
      },
      after: {
        cooldownMinutes: updated.aiCooldownMinutes,
        aiTaskConfigs: updated.aiTaskConfigs,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Updated AI task routing and provider overrides',
    });

    return {
      cooldownMinutes: updated.aiCooldownMinutes,
      taskConfigs: updated.aiTaskConfigs,
    };
  },

  async updatePrompt(
    input: AiPromptUpdateInput,
    actor: AuditActor,
  ): Promise<PromptTemplateDto> {
    const existingList = await systemRepository.listPromptTemplates();
    const before = existingList.find((p) => p.task === input.task);

    const saved = await systemRepository.savePromptTemplate({
      task: input.task,
      systemPrompt: input.systemPrompt,
      note: input.note || 'Updated via Prompt Library',
      updatedBy: actor.email,
    });

    await auditLogRepository.record({
      action: 'ai.prompt.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'prompt_template',
      entityId: input.task,
      before: before ? { version: before.currentVersion, systemPrompt: before.systemPrompt } : null,
      after: { version: saved.currentVersion, systemPrompt: saved.systemPrompt },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: input.note || `Updated prompt for ${input.task}`,
    });

    return saved;
  },

  async revertPrompt(
    input: AiPromptRevertInput,
    actor: AuditActor,
  ): Promise<PromptTemplateDto> {
    const list = await systemRepository.listPromptTemplates();
    const current = list.find((p) => p.task === input.task);
    const target = current?.versions.find((v) => v.version === input.version);
    if (!target) {
      throw new Error(`Prompt version v${input.version} not found for ${input.task}.`);
    }

    return this.updatePrompt(
      {
        task: input.task,
        systemPrompt: target.systemPrompt,
        note: `Reverted to v${input.version}`,
      },
      actor,
    );
  },

  async runPlayground(input: AiPlaygroundInput) {
    const prompts = await systemRepository.listPromptTemplates();
    const stored = prompts.find((p) => p.task === input.task);
    const systemInstruction = input.systemOverride?.trim() || stored?.systemPrompt;

    const result = await generate({
      task: input.task,
      system: systemInstruction,
      prompt: input.prompt,
      temperature: input.temperature,
      maxTokens: input.maxTokens,
    });

    return {
      output: result.text ?? '',
      provider: result.provider,
      keyIndex: result.keyIndex,
      modelName: result.modelName,
      latencyMs: result.latencyMs,
      tokens: result.tokens ?? 0,
    };
  },
};
