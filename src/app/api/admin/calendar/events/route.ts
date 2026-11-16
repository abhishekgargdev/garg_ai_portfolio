import { ok, withAdmin } from '@/lib/api';
import { calendarEventCreateSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const POST = withAdmin(async (req, { actor }) => {
  const payload = calendarEventCreateSchema.parse(await req.json());
  const created = await calendarService.createCustomEvent(payload, actor);
  return ok(created, undefined, 201);
});
