import { ok, withAdmin } from '@/lib/api';
import { linkedinPostUpdateSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin<{ id: string }>(async (_req, { params }) => {
  const post = await linkedinService.getPost(params.id);
  return ok(post);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const body = await req.json();
  const parsed = linkedinPostUpdateSchema.parse(body);
  const updated = await linkedinService.updatePost(params.id, parsed);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  await linkedinService.deletePost(params.id);
  return ok({ deleted: true });
});
