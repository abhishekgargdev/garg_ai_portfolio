import { ok, withAdmin } from '@/lib/api';
import { jdAnalyzeInputSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = jdAnalyzeInputSchema.parse(body);
  const analysis = await resumeService.analyzeJobDescription(parsed);
  return ok(analysis, { matchScore: analysis.matchScore });
});
