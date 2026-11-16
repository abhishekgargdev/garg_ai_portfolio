import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { calendarPresetCreateSchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

const deletePresetSchema = z.object({
  id: z.string().trim().min(1).max(80),
});

export const POST = withAdmin(async (req) => {
  const payload = calendarPresetCreateSchema.parse(await req.json());
  const presets = await calendarService.savePreset(payload);
  return ok({ presets }, undefined, 201);
});

export const DELETE = withAdmin(async (req) => {
  const idFromQuery = req.nextUrl.searchParams.get('id');
  const parsed = deletePresetSchema.parse(
    idFromQuery ? { id: idFromQuery } : await req.json(),
  );
  const presets = await calendarService.deletePreset(parsed.id);
  return ok({ presets });
});
