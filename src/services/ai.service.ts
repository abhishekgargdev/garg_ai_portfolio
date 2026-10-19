import { aiUsageRepository } from '@/repositories/ai-usage.repository';
import { getProviderKeys } from '@/lib/ai/keyPool';
import { AI_PROVIDERS } from '@/constants/ai';

export const aiService = {
  async getDashboardMetrics() {
    const [recent, summary] = await Promise.all([
      aiUsageRepository.listRecent(30),
      aiUsageRepository.getProviderSummary(),
    ]);

    const configuredProviders = AI_PROVIDERS.map((provider) => ({
      provider,
      keyCount: getProviderKeys(provider).length,
    }));

    return {
      recent,
      summary,
      configuredProviders,
    };
  },
};
