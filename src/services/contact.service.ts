import { getEnv, getPublicSiteUrl } from '@/config/env';
import {
  CONTACT_RATE_LIMIT_MAX,
  CONTACT_RATE_LIMIT_WINDOW_SECONDS,
  CONTACT_SPAM_SCORE_THRESHOLD,
  DEFAULT_CONTACT_INFO,
} from '@/constants/contact';
import { ERROR_CODES } from '@/constants/errors';
import { ADMIN_ROUTES } from '@/constants/routes';
import {
  computeContactSpamScore,
  sanitizeContactText,
  verifyCaptchaToken,
} from '@/lib/contact';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { checkRateLimit, hashIdentifier } from '@/lib/rateLimit';
import { getRedis } from '@/lib/redis';
import { contactRepository } from '@/repositories/contact.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import { queryRepository } from '@/repositories/query.repository';
import { systemRepository } from '@/repositories/system.repository';
import type { ContactFormInput, ContactSubmissionResult } from '@/types/contact';

const CONTACT_IDEMPOTENCY_TTL_SECONDS = 86_400; // 24 hours

/**
 * Resolves deduplicated admin/owner notification recipient emails, honoring the
 * Contact Email configured in Admin Settings alongside ADMIN_EMAIL and SMTP_USER.
 */
export async function resolveOwnerNotificationRecipients(): Promise<string[]> {
  const { ADMIN_EMAIL, SMTP_USER } = getEnv();
  const settings = await systemRepository.getSettings().catch(() => null);
  const candidates = [settings?.contactEmail, ADMIN_EMAIL, SMTP_USER]
    .map((val) => (typeof val === 'string' ? val.trim().toLowerCase() : ''))
    .filter((val) => val.includes('@'));

  const unique = Array.from(new Set(candidates));
  return unique.length > 0 ? unique : [DEFAULT_CONTACT_INFO.email];
}

export interface SubmitContactMeta {
  clientIp: string;
  userAgent: string;
  chatTranscript?: string;
}

export interface SubmitContactServiceResult {
  result: ContactSubmissionResult;
  rateLimitRemaining: number;
  rateLimitResetInSeconds: number;
}

export const contactService = {
  /**
   * Handles public contact form submissions:
   * 1. Rate-limit check (3 per hour per IP)
   * 2. Optional CAPTCHA verification
   * 3. Blocked sender rejection (returns 403 if email was blocked in /admin/queries)
   * 4. Sanitization + spam scoring
   * 5. Persistence + dual Nodemailer EJS notifications (contact-ack + new-query-notification)
   */
  async submitContactForm(
    input: ContactFormInput,
    meta: SubmitContactMeta,
  ): Promise<SubmitContactServiceResult> {
    const cleanIdempotencyKey = (input.idempotencyKey ?? '').trim();
    const idempotencyRedisKey = cleanIdempotencyKey
      ? `contact:idem:${hashIdentifier(cleanIdempotencyKey)}`
      : null;

    if (idempotencyRedisKey) {
      const cachedResult = await getRedis()
        .get<ContactSubmissionResult>(idempotencyRedisKey)
        .catch(() => null);
      if (cachedResult && cachedResult.id) {
        return {
          result: cachedResult,
          rateLimitRemaining: CONTACT_RATE_LIMIT_MAX,
          rateLimitResetInSeconds: CONTACT_RATE_LIMIT_WINDOW_SECONDS,
        };
      }
    }

    const rate = await checkRateLimit(
      'contact',
      meta.clientIp,
      CONTACT_RATE_LIMIT_MAX,
      CONTACT_RATE_LIMIT_WINDOW_SECONDS,
    );

    if (!rate.allowed) {
      throw new AppError(
        ERROR_CODES.RATE_LIMITED,
        `Too many messages sent. Please wait ${Math.ceil(rate.resetInSeconds / 60)} minute(s) before trying again.`,
        429,
        { retryAfterSeconds: rate.resetInSeconds },
      );
    }

    const captcha = await verifyCaptchaToken(input.captchaToken ?? '', meta.clientIp);
    if (!captcha.verified) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Human verification failed. Please complete the challenge and submit again.',
        400,
      );
    }

    const sanitizedName = sanitizeContactText(input.name);
    const sanitizedEmail = sanitizeContactText(input.email).toLowerCase();
    const sanitizedPhone = sanitizeContactText(input.phone ?? '');
    const sanitizedMessage = sanitizeContactText(input.message, true);
    const sanitizedUserAgent = sanitizeContactText(meta.userAgent).slice(0, 300);

    const isBlocked = await queryRepository.isEmailBlocked(sanitizedEmail);
    if (isBlocked) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'We are unable to accept messages from this email address.',
        403,
      );
    }

    const spamScore = computeContactSpamScore({
      name: sanitizedName,
      email: sanitizedEmail,
      message: sanitizedMessage,
      honeypot: input.website,
    });
    const isLikelySpam =
      Boolean(input.website && input.website.trim().length > 0) ||
      spamScore >= CONTACT_SPAM_SCORE_THRESHOLD;

    const ipHash = hashIdentifier(meta.clientIp);
    const status = isLikelySpam ? 'spam' : 'new';

    const saved = await contactRepository.createQuery({
      name: sanitizedName,
      email: sanitizedEmail,
      phone: sanitizedPhone,
      subject: input.subject,
      message: sanitizedMessage,
      status,
      source: input.source,
      conversationId: input.conversationId ?? null,
      ipHash,
      userAgent: sanitizedUserAgent,
      spamScore,
    });

    let confirmationSent = false;
    let notificationSent = false;

    if (!isLikelySpam && isMailerConfigured()) {
      const ownerRecipients = await resolveOwnerNotificationRecipients();
      const replyToAddress = ownerRecipients[0] || DEFAULT_CONTACT_INFO.email;
      const siteUrl = getPublicSiteUrl();
      const adminQueryUrl = `${siteUrl}${ADMIN_ROUTES.QUERY_DETAIL(saved.id)}`;
      const formattedTimestamp = new Date(saved.createdAt).toUTCString();
      const messagePreview =
        sanitizedMessage.length > 280
          ? `${sanitizedMessage.slice(0, 277)}...`
          : sanitizedMessage;

      try {
        await sendMail({
          to: ownerRecipients,
          subject: `[Portfolio Inquiry] ${input.subject} — ${sanitizedName}`,
          template: 'new-query-notification',
          data: {
            name: sanitizedName,
            email: sanitizedEmail,
            phone: sanitizedPhone,
            subject: input.subject,
            message: sanitizedMessage,
            source: input.source,
            conversationId: input.conversationId ?? null,
            chatTranscript: meta.chatTranscript ?? '',
            spamScore,
            receivedAt: formattedTimestamp,
            adminQueryUrl,
          },
          replyTo: sanitizedEmail,
        });
        notificationSent = true;
      } catch (err) {
        logger.warn('Admin contact notification email failed', {
          queryId: saved.id,
          recipients: ownerRecipients,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      try {
        await sendMail({
          to: sanitizedEmail,
          subject: `Thanks for reaching out — ${input.subject} | Abhishek Garg`,
          template: 'contact-ack',
          data: {
            name: sanitizedName,
            subject: input.subject,
            receivedAt: formattedTimestamp,
            referenceId: saved.id,
            messagePreview,
          },
          replyTo: replyToAddress,
        });
        confirmationSent = true;
      } catch (err) {
        logger.warn('Visitor contact confirmation email failed', {
          queryId: saved.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!isLikelySpam) {
      await notificationRepository
        .create({
          type: 'query',
          severity: 'info',
          title: `New inquiry from ${sanitizedName}`,
          message: `${input.subject}: ${sanitizedMessage.slice(0, 140)}`,
          href: ADMIN_ROUTES.QUERY_DETAIL(saved.id),
        })
        .catch(() => undefined);

      void import('@/services/push.service')
        .then(({ pushService }) =>
          pushService.sendPush({
            eventType: 'new_query',
            title: 'New Portfolio Inquiry',
            body: 'A new visitor message arrived in your Contact Inbox.',
            url: ADMIN_ROUTES.INBOX,
            tag: 'ag-new-query',
          }),
        )
        .catch(() => undefined);
    }

    const finalResult: ContactSubmissionResult = {
      id: saved.id,
      receivedAt: saved.createdAt,
      confirmationSent,
      notificationSent,
    };

    if (idempotencyRedisKey) {
      await getRedis()
        .set(idempotencyRedisKey, finalResult, { ex: CONTACT_IDEMPOTENCY_TTL_SECONDS })
        .catch(() => undefined);
    }

    return {
      result: finalResult,
      rateLimitRemaining: rate.remaining,
      rateLimitResetInSeconds: rate.resetInSeconds,
    };
  },
};
