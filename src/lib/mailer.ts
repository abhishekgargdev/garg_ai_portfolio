import nodemailer, { type Transporter } from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';
import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { EmailTemplateName } from '@/lib/emails/templates';
import { emailTemplateService } from '@/services/email-template.service';

let pooledTransporter: Transporter | null = null;

/**
 * Returns true when all required SMTP credentials are present in server env.
 */
export function isMailerConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = getEnv();
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

function createTransporter(): Transporter {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = getEnv();
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'SMTP credentials are not configured in environment secrets.',
      503,
    );
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE === 'true',
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });
}

function getTransporter(): Transporter {
  if (!pooledTransporter) {
    pooledTransporter = createTransporter();
  }
  return pooledTransporter;
}

export interface SendMailInput {
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  template: EmailTemplateName;
  data: Record<string, unknown>;
  replyTo?: string;
  attachments?: Mail.Attachment[];
}

/**
 * Renders a bundled EJS template (HTML + plain-text fallback) and dispatches email via Nodemailer.
 */
export async function sendMail(input: SendMailInput): Promise<{ messageId: string }> {
  const transporter = getTransporter();
  const { SMTP_FROM, SMTP_USER } = getEnv();
  const bundle = await emailTemplateService.resolveEmailBundleAsync(input.template, {
    subject: input.subject,
    ...input.data,
  });
  const finalSubject = bundle.subject?.trim() || input.subject;

  try {
    const info = await transporter.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to: input.to,
      cc: input.cc && input.cc.length > 0 ? input.cc : undefined,
      bcc: input.bcc && input.bcc.length > 0 ? input.bcc : undefined,
      subject: finalSubject,
      html: bundle.html,
      text: bundle.text,
      replyTo: input.replyTo,
      attachments: input.attachments && input.attachments.length > 0 ? input.attachments : undefined,
    });
    logger.info('Email dispatched', { template: input.template, messageId: info.messageId });
    return { messageId: info.messageId };
  } catch (err) {
    pooledTransporter = null;
    logger.error('Failed to send email', {
      template: input.template,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AppError(ERROR_CODES.EMAIL_ERROR, 'Failed to send email', 502);
  }
}
