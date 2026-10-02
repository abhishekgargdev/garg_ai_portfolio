export interface ReplyTemplateContext {
  name: string;
  subject: string;
  email?: string;
}

/**
 * Interpolates supported placeholders ({{name}}, {{subject}}, {{email}}) in reply templates.
 * Pure client- and server-safe helper with literal replacement (no template-engine execution).
 */
export function interpolateReplyVariables(text: string, context: ReplyTemplateContext): string {
  return text
    .replace(/\{\{\s*name\s*\}\}/gi, context.name)
    .replace(/\{\{\s*subject\s*\}\}/gi, context.subject)
    .replace(/\{\{\s*email\s*\}\}/gi, context.email ?? '');
}

/**
 * Detects unique {{variable}} placeholders referenced inside a reply template.
 */
export function extractTemplateVariables(subject: string, body: string): string[] {
  const matches = `${subject} ${body}`.match(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g) ?? [];
  const normalized = matches.map((token) =>
    token.replace(/\s+/g, '').toLowerCase(),
  );
  return Array.from(new Set(normalized));
}
