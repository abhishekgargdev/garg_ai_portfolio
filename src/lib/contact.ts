import { getEnv } from '@/config/env';

/**
 * Strips HTML tags and control characters from visitor contact input.
 */
export function sanitizeContactText(raw: string, preserveNewlines = false): string {
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  const withoutControls = preserveNewlines
    ? withoutTags.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : withoutTags.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return withoutControls.trim();
}

export function computeContactSpamScore(input: {
  name: string;
  email: string;
  message: string;
  honeypot?: string;
}): number {
  let score = 0;
  if (input.honeypot && input.honeypot.trim().length > 0) score += 80;
  const links = input.message.match(/https?:\/\//gi) ?? [];
  if (links.length >= 2) score += 35;
  if (/\b(backlinks|casino|crypto giveaway|viagra|guaranteed #1|seo boost|buy followers)\b/i.test(input.message)) {
    score += 45;
  }
  if (input.message.length > 0 && input.message === input.message.toUpperCase() && input.message.length > 40) {
    score += 20;
  }
  return Math.min(100, score);
}

export async function verifyCaptchaToken(
  token: string,
  clientIp: string,
): Promise<{ verified: boolean }> {
  const { CAPTCHA_PROVIDER, CAPTCHA_SECRET_KEY } = getEnv();
  if (CAPTCHA_PROVIDER === 'none' || !CAPTCHA_SECRET_KEY) {
    return { verified: true };
  }
  if (!token) {
    return { verified: false };
  }

  const endpoint =
    CAPTCHA_PROVIDER === 'turnstile'
      ? 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
      : 'https://hcaptcha.com/siteverify';

  try {
    const body = new URLSearchParams({
      secret: CAPTCHA_SECRET_KEY,
      response: token,
      remoteip: clientIp,
    });
    const res = await fetch(endpoint, { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean };
    return { verified: Boolean(data.success) };
  } catch {
    return { verified: false };
  }
}
