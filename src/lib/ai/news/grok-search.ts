import { getEnv } from '@/config/env';
import { NEWS_CATEGORY_DEFINITIONS, NEWS_HTTP_TIMEOUT_MS, type NewsCategory } from '@/constants/news';
import { acquireKey } from '@/lib/ai/keyPool';
import { newsAiArraySchema } from '@/lib/validators/news';
import type { NewsAiItem } from '@/types/news';

interface GrokSearchResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

/**
 * Layer 3 Optional Provider: queries Grok live search ONLY when enabled in settings
 * (`useGrokSearch: true`) and silently skips on any error or missing API key.
 */
export async function fetchGrokLiveSearchNews(params: {
  category: NewsCategory;
  maxItems: number;
  maxAgeDays: number;
  regions: string[];
  keywords: string[];
}): Promise<{ items: NewsAiItem[]; providerLabel: string }> {
  try {
    const selected = await acquireKey('grok');
    if (!selected) {
      return { items: [], providerLabel: 'grok-search' };
    }

    const { GROK_BASE_URL, GROK_MODEL } = getEnv();
    const def = NEWS_CATEGORY_DEFINITIONS[params.category];
    const endpoint = `${GROK_BASE_URL.replace(/\/+$/, '')}/chat/completions`;

    const prompt = [
      `Find up to ${params.maxItems} genuine, recent (last ${params.maxAgeDays} days) news items for: ${def.label} (${params.regions.join(', ')}; keywords: ${params.keywords.slice(0, 6).join(', ')}).`,
      'Only include stories with a real, clickable source URL from your live search results.',
      'Return ONLY a JSON array of objects: { "title", "summary" (<= 60 words), "sourceName", "sourceUrl", "publishedAt" (ISO or null), "whyItMatters", "postAngle" }.',
    ].join('\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NEWS_HTTP_TIMEOUT_MS * 2);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${selected.key}`,
        },
        body: JSON.stringify({
          model: GROK_MODEL,
          messages: [
            {
              role: 'system',
              content:
                'Return strictly sourced news stories as a JSON array. Never fabricate URLs or stories.',
            },
            { role: 'user', content: prompt },
          ],
          search_parameters: { mode: 'on' },
          temperature: 0.2,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return { items: [], providerLabel: 'grok-search' };
      }

      const data = (await response.json()) as GrokSearchResponse;
      const content = (data.choices?.[0]?.message?.content ?? '').trim();
      const start = content.indexOf('[');
      const end = content.lastIndexOf(']');
      if (start < 0 || end <= start) {
        return { items: [], providerLabel: 'grok-search' };
      }

      const parsedJson: unknown = JSON.parse(content.slice(start, end + 1));
      if (!Array.isArray(parsedJson)) {
        return { items: [], providerLabel: 'grok-search' };
      }

      const valid: NewsAiItem[] = [];
      for (const row of parsedJson) {
        const checked = newsAiArraySchema.element.safeParse(row);
        if (checked.success) {
          valid.push(checked.data);
        }
      }

      return { items: valid.slice(0, params.maxItems), providerLabel: 'grok-search' };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Layer 3 is strictly optional and skips silently on any error
    return { items: [], providerLabel: 'grok-search' };
  }
}
