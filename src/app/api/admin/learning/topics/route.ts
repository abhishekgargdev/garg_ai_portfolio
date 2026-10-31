import { ok, withAdmin } from '@/lib/api';
import {
  generateDailyTopicsSchema,
  listTopicsQuerySchema,
} from '@/lib/validators/learning';
import { learningRepository } from '@/repositories/learning.repository';
import { learningService } from '@/services/learning.service';

export const GET = withAdmin(async (req) => {
  const query = listTopicsQuerySchema.parse({
    status: req.nextUrl.searchParams.get('status') ?? undefined,
    category: req.nextUrl.searchParams.get('category') ?? undefined,
    difficulty: req.nextUrl.searchParams.get('difficulty') ?? undefined,
    q: req.nextUrl.searchParams.get('q') ?? undefined,
  });

  const all = await learningRepository.listTopics(250);
  const needle = query.q.toLowerCase();
  const items = all.filter((item) => {
    if (query.status !== 'all' && item.status !== query.status) return false;
    if (query.category !== 'all' && item.category !== query.category) return false;
    if (query.difficulty !== 'all' && item.difficulty !== query.difficulty) return false;
    if (
      needle &&
      !item.title.toLowerCase().includes(needle) &&
      !item.domain.toLowerCase().includes(needle) &&
      !item.why.toLowerCase().includes(needle)
    ) {
      return false;
    }
    return true;
  });

  return ok({ items }, { total: items.length });
});

export const POST = withAdmin(async (req) => {
  const raw = await req.text();
  const body = raw.trim() ? JSON.parse(raw) : {};
  const parsed = generateDailyTopicsSchema.parse(body);
  const result = await learningService.generateDailyTopics(parsed);
  return ok(result, {
    dateKey: result.dateKey,
    createdCount: result.created.length,
    reusedExisting: result.reusedExisting,
  });
});
