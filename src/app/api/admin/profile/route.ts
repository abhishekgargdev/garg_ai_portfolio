import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { adminProfileService } from '@/services/admin-profile.service';

const revertBodySchema = z.object({
  action: z.literal('revert'),
  version: z.number().int().positive(),
});

export const GET = withAdmin(async () => {
  const snapshot = await adminProfileService.getWorkspace();
  return ok(snapshot);
});

export const PUT = withAdmin(async (req, { session }) => {
  const raw = await req.json();
  const updated = await adminProfileService.saveWorkspace(raw, session.email);
  return ok(updated);
});

export const POST = withAdmin(async (req, { session }) => {
  const raw = await req.json();
  const parsed = revertBodySchema.parse(raw);
  const restored = await adminProfileService.revertToVersion(parsed.version, session.email);
  return ok(restored);
});
