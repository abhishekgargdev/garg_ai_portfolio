import { ok, withAdmin } from '@/lib/api';
import { calendarSettingsPatchSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const GET = withAdmin(async () => {
  const settings = await calendarService.getSettings();
  return ok(settings);
});

export const PUT = withAdmin(async (req, { actor }) => {
  const payload = calendarSettingsPatchSchema.parse(await req.json());
  const updated = await calendarService.updateSettings(payload, actor);
  return ok(updated);
});

/**
 * Rotates the private iCal subscription feed token and returns the raw feed URL once.
 */
export const POST = withAdmin(async (_req, { actor }) => {
  const rotated = await calendarService.rotateIcsToken(actor);
  return ok(rotated, undefined, 201);
});
