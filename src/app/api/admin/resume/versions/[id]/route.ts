import { ok, withAdmin } from '@/lib/api';
import { resumeService } from '@/services/resume.service';

export const GET = withAdmin<{ id: string }>(async (_req, { params }) => {
  const version = await resumeService.getVersion(params.id);
  return ok(version);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  await resumeService.deleteVersion(params.id);
  return ok({ deleted: true, id: params.id });
});
