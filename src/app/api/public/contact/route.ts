import { getClientIp, ok, withHandler } from '@/lib/api';
import { contactFormSchema } from '@/lib/validators/contact';
import { contactService } from '@/services/contact.service';

export const POST = withHandler(async (req) => {
  const raw = await req.json();
  const parsed = contactFormSchema.parse(raw);
  const { result, rateLimitRemaining, rateLimitResetInSeconds } =
    await contactService.submitContactForm(parsed, {
      clientIp: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? '',
    });

  return ok(
    result,
    {
      rateLimit: {
        remaining: rateLimitRemaining,
        resetInSeconds: rateLimitResetInSeconds,
      },
    },
    201,
  );
});
