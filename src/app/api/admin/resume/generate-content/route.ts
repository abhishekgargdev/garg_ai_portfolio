import { ok, withAdmin } from '@/lib/api';
import { generateContentInputSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = generateContentInputSchema.parse(body);
  const content = await resumeService.generateTailoredContent(parsed);
  return ok(content, {
    experiences: content.experiences.length,
    projects: content.projects.length,
    matchedKeywords: content.matchedKeywords.length,
  });
});
