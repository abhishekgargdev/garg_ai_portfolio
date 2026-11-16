import { ok, withAdmin } from '@/lib/api';
import { calendarRescheduleSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const POST = withAdmin(async (req, { actor }) => {
  const payload = calendarRescheduleSchema.parse(await req.json());
  const result = await calendarService.rescheduleEvent(payload, actor);
  return ok(result);
});
