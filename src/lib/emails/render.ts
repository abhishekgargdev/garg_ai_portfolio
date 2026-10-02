import ejs from 'ejs';
import { getPublicSiteUrl } from '@/config/env';
import {
  EMAIL_TEMPLATES,
  EMAIL_TEXT_TEMPLATES,
  type EmailTemplateName,
} from '@/lib/emails/templates';

/**
 * Renders a bundled HTML EJS template string with strict XML/HTML escaping.
 */
export function renderEmailTemplate(
  template: EmailTemplateName,
  data: Record<string, unknown>,
): string {
  const source = EMAIL_TEMPLATES[template];
  return ejs.render(
    source,
    {
      siteUrl: getPublicSiteUrl(),
      ...data,
    },
    { escape: ejs.escapeXML },
  );
}

/**
 * Renders the paired plain-text EJS fallback template for email clients without HTML support.
 */
export function renderEmailTextTemplate(
  template: EmailTemplateName,
  data: Record<string, unknown>,
): string {
  const source = EMAIL_TEXT_TEMPLATES[template];
  return ejs
    .render(source, {
      siteUrl: getPublicSiteUrl(),
      ...data,
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Renders both HTML and plain-text variants of an email template in one call.
 */
export function renderEmailBundle(
  template: EmailTemplateName,
  data: Record<string, unknown>,
): { html: string; text: string } {
  return {
    html: renderEmailTemplate(template, data),
    text: renderEmailTextTemplate(template, data),
  };
}

export {
  extractTemplateVariables,
  interpolateReplyVariables,
  type ReplyTemplateContext,
} from '@/lib/emails/variables';
