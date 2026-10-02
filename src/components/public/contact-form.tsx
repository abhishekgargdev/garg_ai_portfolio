'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, CloudOff, Send } from 'lucide-react';
import { CONTACT_SUBJECTS, type ContactSubjectValue } from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import { Button, FormField, Input, Select, Textarea, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import {
  enqueueContactSubmission,
  flushQueuedContactSubmissions,
  generateIdempotencyKey,
  listQueuedContactSubmissions,
} from '@/lib/pwa/offline-queue';
import type { ContactSubmissionResult } from '@/types/contact';

export function ContactForm() {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState<ContactSubjectValue>('Job Opportunity');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<ContactSubmissionResult | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const [pendingQueuedCount, setPendingQueuedCount] = useState(0);

  useEffect(() => {
    let active = true;
    const syncQueue = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const res = await flushQueuedContactSubmissions().catch(() => null);
        if (active && res && res.sent > 0) {
          toast.success(
            'Queued message delivered',
            `${res.sent} offline inquiry ${res.sent === 1 ? 'was' : 'were'} sent automatically.`,
          );
        }
      }
      const list = await listQueuedContactSubmissions().catch(() => []);
      if (active) setPendingQueuedCount(list.length);
    };

    void syncQueue();
    const onOnline = () => void syncQueue();
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
    };
  }, [toast]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const idempotencyKey = generateIdempotencyKey();

    const queueOffline = async () => {
      await enqueueContactSubmission({
        idempotencyKey,
        name,
        email,
        phone,
        subject,
        message,
        website,
      });
      const list = await listQueuedContactSubmissions().catch(() => []);
      setPendingQueuedCount(list.length);
      setQueuedNotice(idempotencyKey);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      toast.info(
        'Saved offline',
        'Your inquiry is safely queued and will send automatically when you reconnect.',
      );
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        await queueOffline();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      const res = await http.post<ContactSubmissionResult>(API_ROUTES.PUBLIC_CONTACT, {
        name,
        email,
        phone,
        subject,
        message,
        website,
        source: 'home',
        idempotencyKey,
      });
      setSubmitted(res.data);
      setQueuedNotice(null);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      toast.success('Message received', 'Your inquiry has been delivered to Abhishek Garg.');
    } catch (err) {
      const isNetworkError =
        err instanceof TypeError ||
        (err instanceof Error && /network|failed to fetch|offline/i.test(err.message));
      if (isNetworkError) {
        await queueOffline();
      } else {
        toast.error(
          'Could not send message',
          err instanceof Error ? err.message : 'Please check your input and try again.',
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (queuedNotice) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-amber-500/40 bg-[var(--bg-surface)] p-6">
        <div className="flex items-start gap-3">
          <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Queued for delivery when back online
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              You appear to be offline. Your message has been saved securely on this device and will
              be delivered automatically once your connection returns.
            </p>
            <p className="font-mono text-xs text-[var(--text-muted)]">
              Queue ID: {queuedNotice}
            </p>
            <Button variant="secondary" size="sm" onClick={() => setQueuedNotice(null)}>
              Write another message
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]" />
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Inquiry received
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Thanks for reaching out. Reference ID:{' '}
              <span className="font-mono text-xs text-[var(--accent-teal)]">{submitted.id}</span>
            </p>
            <Button variant="secondary" size="sm" onClick={() => setSubmitted(null)}>
              Send another inquiry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
    >
      {pendingQueuedCount > 0 && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {pendingQueuedCount} offline message{pendingQueuedCount === 1 ? '' : 's'} queued — will
            send automatically once online.
          </span>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full Name" htmlFor="contact-name" required>
          <Input
            id="contact-name"
            required
            minLength={2}
            disabled={isSubmitting}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
        </FormField>
        <FormField label="Email Address" htmlFor="contact-email" required>
          <Input
            id="contact-email"
            type="email"
            required
            disabled={isSubmitting}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Phone (optional)" htmlFor="contact-phone">
          <Input
            id="contact-phone"
            disabled={isSubmitting}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 / +1 ..."
          />
        </FormField>
        <FormField label="Subject" htmlFor="contact-subject" required>
          <Select
            id="contact-subject"
            disabled={isSubmitting}
            value={subject}
            onChange={(e) => setSubject(e.target.value as ContactSubjectValue)}
          >
            {CONTACT_SUBJECTS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      {/* Honeypot trap */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        aria-hidden="true"
        className="hidden"
      />

      <FormField
        label="Message"
        htmlFor="contact-message"
        required
        hint="Minimum 20 characters. Blocked sender addresses are automatically rejected."
      >
        <Textarea
          id="contact-message"
          rows={5}
          required
          minLength={20}
          disabled={isSubmitting}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell Abhishek about your role, project architecture, or collaboration idea..."
        />
      </FormField>

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          size="md"
          isLoading={isSubmitting}
          leftIcon={<Send className="h-4 w-4" />}
        >
          Send Inquiry
        </Button>
      </div>
    </form>
  );
}
