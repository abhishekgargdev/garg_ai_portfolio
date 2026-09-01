import { ok, withHandler } from '@/lib/api';

export const GET = withHandler(async () => {
  return ok({ status: 'ok', timestamp: new Date().toISOString() });
});
