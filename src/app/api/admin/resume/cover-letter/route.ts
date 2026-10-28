import { ok, withAdmin } from '@/lib/api';
import { coverLetterInputSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = coverLetterInputSchema.parse(body);
  const result = await resumeService.generateCoverLetter(parsed);
  return ok(result, { wordCount: result.wordCount });
});
