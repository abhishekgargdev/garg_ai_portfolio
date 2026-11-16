import { ok, withAdmin } from '@/lib/api';
import { generateDayPostSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const POST = withAdmin(async (req, { actor }) => {
  const payload = generateDayPostSchema.parse(await req.json());
  const post = await calendarService.generatePostForDay(
    payload.date,
    payload.extraContext,
    actor,
  );
  return ok(post, undefined, 201);
});
