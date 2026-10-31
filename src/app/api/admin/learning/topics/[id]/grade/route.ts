import { ok, withAdmin } from '@/lib/api';
import { gradeQuestionInputSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const parsed = gradeQuestionInputSchema.parse(body);
  const result = await learningService.gradeQuestionAnswer(id, parsed);
  return ok(result, {
    score: result.gradedQuestion.score,
    quizScore: result.topic.quizScore,
  });
});
