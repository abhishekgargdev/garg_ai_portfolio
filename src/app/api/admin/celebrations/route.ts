import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import {
  celebrationDayCreateSchema,
  celebrationImportSchema,
  celebrationListQuerySchema,
} from '@/lib/validators/celebrations';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

const aiSuggestBodySchema = z.object({
  mode: z.literal('ai-suggest'),
  topic: z.string().trim().min(2).max(160),
});

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const query = celebrationListQuerySchema.parse({
    kind: sp.get('kind') ?? undefined,
    category: sp.get('category') ?? undefined,
    status: sp.get('status') ?? undefined,
    month: sp.get('month') ?? undefined,
    year: sp.get('year') ?? undefined,
    active: sp.get('active') ?? undefined,
    search: sp.get('search') ?? undefined,
  });

  const data = await celebrationVerifyService.listCelebrations(query);
  return ok(data, { count: data.items.length, year: data.year });
});

export const POST = withAdmin(async (req) => {
  const body = (await req.json()) as Record<string, unknown>;

  if (body?.mode === 'ai-suggest') {
    const parsed = aiSuggestBodySchema.parse(body);
    const draft = await celebrationVerifyService.suggestCelebrationDraft(parsed.topic);
    return ok({ draft });
  }

  if (body?.mode === 'import' || Array.isArray(body?.items)) {
    const parsed = celebrationImportSchema.parse(body);
    const result = await celebrationVerifyService.importCelebrations(parsed);
    return ok(result);
  }

  const parsed = celebrationDayCreateSchema.parse(body);
  const created = await celebrationVerifyService.createCelebration(parsed);
  return ok(created, undefined, 201);
});
