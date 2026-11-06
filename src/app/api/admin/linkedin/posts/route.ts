import { z } from 'zod';
import { LINKEDIN_POST_STATUSES } from '@/constants/linkedin';
import { ok, withAdmin } from '@/lib/api';
import { linkedinPostCreateSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

const statusQuerySchema = z.enum(LINKEDIN_POST_STATUSES).optional();

export const GET = withAdmin(async (req) => {
  const status = statusQuerySchema.parse(req.nextUrl.searchParams.get('status') ?? undefined);
  const posts = await linkedinService.listPosts(status);
  return ok({ items: posts }, { total: posts.length });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = linkedinPostCreateSchema.parse(body);
  const created = await linkedinService.createPost(parsed);
  return ok(created, {}, 201);
});
