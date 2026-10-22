'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Edit3, Send, X } from 'lucide-react';
import { CHAT_BUTTON_EVENT_IDS } from '@/constants/chatbot';
import { CONTACT_SUBJECTS, type ContactSubjectValue } from '@/constants/contact';
import { Button } from '@/components/ui';
import { chatQueryDraftSchema } from '@/lib/validators/chatbot';
import type { ChatButtonEvent, ChatRichBlock } from '@/types/chatbot';

type FormBlock = Extract<ChatRichBlock, { type: 'form' }>;

export interface ChatQueryFormProps {
  block: FormBlock;
  disabled?: boolean;
  onButtonEvent: (event: ChatButtonEvent, optimisticUserText?: string) => Promise<void>;
}

export function ChatQueryForm({ block, disabled = false, onButtonEvent }: ChatQueryFormProps) {
  const [name, setName] = useState(block.initialValues?.name ?? '');
  const [email, setEmail] = useState(block.initialValues?.email ?? '');
  const [subject, setSubject] = useState<ContactSubjectValue>(
    block.initialValues?.subject ?? 'Other',
  );
  const [message, setMessage] = useState(block.initialValues?.message ?? '');
  const [website, setWebsite] = useState(''); // Honeypot
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  if (block.submittedQueryId) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3.5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[var(--status-success)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{block.title}</span>
        </div>
        {block.description ? (
          <p className="mt-1.5 text-[var(--text-secondary)]">{block.description}</p>
        ) : null}
      </div>
    );
  }

  if (block.confirmSummary) {
    const summary = block.confirmSummary;
    const handleConfirm = async () => {
      setSubmitting(true);
      try {
        await onButtonEvent(
          {
            type: 'button',
            id: CHAT_BUTTON_EVENT_IDS.CONFIRM_QUERY_SUBMIT,
            payload: { confirmToken: summary.confirmToken },
          },
          'Confirmed — send my message to Abhishek',
        );
      } finally {
        setSubmitting(false);
      }
    };

    const handleEdit = async () => {
      setSubmitting(true);
      try {
        await onButtonEvent({
          type: 'button',
          id: CHAT_BUTTON_EVENT_IDS.EDIT_QUERY_DRAFT,
        });
      } finally {
        setSubmitting(false);
      }
    };

    const handleCancel = async () => {
      setSubmitting(true);
      try {
        await onButtonEvent({
          type: 'button',
          id: CHAT_BUTTON_EVENT_IDS.CANCEL_QUERY_DRAFT,
        });
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3.5 text-xs">
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{block.title}</p>
          {block.description ? (
            <p className="mt-0.5 text-[var(--text-muted)]">{block.description}</p>
          ) : null}
        </div>
        <dl className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5 text-[var(--text-secondary)]">
          <div>
            <dt className="inline font-medium text-[var(--text-muted)]">Name: </dt>
            <dd className="inline text-[var(--text-primary)]">{summary.name}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-[var(--text-muted)]">Email: </dt>
            <dd className="inline text-[var(--text-primary)]">{summary.email}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-[var(--text-muted)]">Subject: </dt>
            <dd className="inline text-[var(--text-primary)]">{summary.subject}</dd>
          </div>
          <div className="pt-1">
            <dt className="font-medium text-[var(--text-muted)]">Message:</dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words text-[var(--text-primary)]">
              {summary.message}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            isLoading={submitting}
            disabled={disabled || submitting}
            onClick={handleConfirm}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Confirm &amp; Send</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled || submitting}
            onClick={handleEdit}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || submitting}
            onClick={handleCancel}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </Button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    const parsed = chatQueryDraftSchema.safeParse({
      name,
      email,
      subject,
      message,
      website,
    });
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrs[key]) nextErrs[key] = issue.message;
      }
      setFieldErrors(nextErrs);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await onButtonEvent({
        type: 'button',
        id: CHAT_BUTTON_EVENT_IDS.PREPARE_QUERY_CONFIRM,
        payload: parsed.data,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-xs"
      noValidate
    >
      <div>
        <p className="font-semibold text-[var(--text-primary)]">{block.title}</p>
        {block.description ? (
          <p className="mt-0.5 text-[var(--text-muted)]">{block.description}</p>
        ) : null}
      </div>

      {/* Honeypot */}
      <div className="sr-only" aria-hidden="true">
        <label>
          Website
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>

      <div className="space-y-1">
        <label className="block font-medium text-[var(--text-secondary)]">
          Your name
          <input
            type="text"
            value={name}
            disabled={disabled || submitting}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            className="mt-1 min-h-10 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
          />
        </label>
        {fieldErrors.name ? (
          <p className="text-[11px] text-[var(--status-error)]">{fieldErrors.name}</p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label className="block font-medium text-[var(--text-secondary)]">
          Email
          <input
            type="email"
            value={email}
            disabled={disabled || submitting}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@company.com"
            className="mt-1 min-h-10 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
          />
        </label>
        {fieldErrors.email ? (
          <p className="text-[11px] text-[var(--status-error)]">{fieldErrors.email}</p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label className="block font-medium text-[var(--text-secondary)]">
          Topic
          <select
            value={subject}
            disabled={disabled || submitting}
            onChange={(e) => setSubject(e.target.value as ContactSubjectValue)}
            className="mt-1 min-h-10 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
          >
            {CONTACT_SUBJECTS.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1">
        <label className="block font-medium text-[var(--text-secondary)]">
          Message
          <textarea
            rows={3}
            value={message}
            disabled={disabled || submitting}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share details about the role, project, or question..."
            className="mt-1 w-full resize-none rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
          />
        </label>
        {fieldErrors.message ? (
          <p className="text-[11px] text-[var(--status-error)]">{fieldErrors.message}</p>
        ) : null}
      </div>

      <Button
        type="submit"
        size="sm"
        variant="primary"
        isLoading={submitting}
        disabled={disabled || submitting}
        className="w-full"
      >
        <span>Review &amp; Confirm</span>
      </Button>
    </form>
  );
}
