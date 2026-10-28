import { ok, withAdmin } from '@/lib/api';
import { setDefaultResumeSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const POST = withAdmin(async (req, { session }) => {
  const body = await req.json();
  const parsed = setDefaultResumeSchema.parse(body);
  const updated = await resumeService.setDefaultVersion(parsed.versionId, session.email);
  return ok(updated, { publicDefaultUrl: updated.pdfUrl });
});
