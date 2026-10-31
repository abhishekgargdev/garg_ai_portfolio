import { ok, withAdmin } from '@/lib/api';
import { systemDesignSubmitSchema } from '@/lib/validators/learning';
import { learningRepository } from '@/repositories/learning.repository';
import { learningService } from '@/services/learning.service';

export const GET = withAdmin(async () => {
  const items = await learningRepository.listSystemDesignAttempts();
  return ok({ items }, { total: items.length });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = systemDesignSubmitSchema.parse(body);
  const attempt = await learningService.submitSystemDesignAttempt(parsed);
  return ok(attempt, {
    reviewed: attempt.status === 'reviewed',
    overallScore: attempt.review?.overallScore ?? null,
  });
});
