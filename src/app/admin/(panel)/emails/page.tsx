import { EMAIL_TEMPLATES, type EmailTemplateName } from '@/lib/emails/templates';

const CANONICAL_TEMPLATES: Array<{
  name: EmailTemplateName;
  purpose: string;
}> = [
  {
    name: 'contact-ack',
    purpose: 'Auto-acknowledgement dispatched to visitors after submitting the contact form.',
  },
  {
    name: 'new-query-notification',
    purpose: 'Instant admin notification with sender metadata, spam score, and /admin/queries/[id] deep link.',
  },
  {
    name: 'reply',
    purpose: 'Branded admin reply email with reply body, attachment links, quoted original message, and signature.',
  },
];

export default function AdminEmailsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
          Bundled EJS Email Templates
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Stored as TypeScript string constants in src/lib/emails/templates.ts and rendered via
          src/lib/emails/render.ts with HTML escaping.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {CANONICAL_TEMPLATES.map((item) => (
          <div
            key={item.name}
            className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <h2 className="font-mono text-xs font-semibold text-[var(--accent-teal)]">
              {item.name}
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.purpose}</p>
            <p className="text-[11px] text-[var(--text-muted)] tabular-numerals">
              Template size: {EMAIL_TEMPLATES[item.name].length.toLocaleString()} bytes
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
