import { ok, withAdmin } from '@/lib/api';
import { calendarEventUpdateSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const payload = calendarEventUpdateSchema.parse(await req.json());
  const updated = await calendarService.updateCustomEvent(params.id, payload, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  await calendarService.deleteCustomEvent(params.id, actor);
  return ok({ deleted: true, id: params.id });
});
