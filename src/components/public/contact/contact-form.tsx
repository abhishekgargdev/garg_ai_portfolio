'use client';

import { useCallback, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { AlertTriangle, RotateCcw, Send } from 'lucide-react';
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  CONTACT_SUBJECTS,
} from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import { useMutation } from '@/hooks/use-api';
import { apiClient } from '@/lib/http';
import { cn } from '@/lib/utils';
import { contactFormSchema } from '@/lib/validators/contact';
import { ContactCaptchaWidget } from '@/components/public/contact/contact-captcha-widget';
import { ContactSuccessCelebration } from '@/components/public/contact/contact-confetti';
import { Button, FormField, Input, Select, Textarea } from '@/components/ui';
import type { ContactFormInput, ContactSubmissionResult } from '@/types/contact';

type ContactFormRawValues = z.input<typeof contactFormSchema>;

const SUBJECT_OPTIONS = CONTACT_SUBJECTS.map((subject) => ({
  label: subject,
  value: subject,
}));

export interface ContactFormProps {
  source?: 'home' | 'contact-page';
}

/**
 * Validated contact form powered by react-hook-form + Zod, useMutation + apiClient,
 * live message character counter, hidden honeypot, optional Turnstile/hCaptcha,
 * animated success celebration, and retryable error state.
 */
export function ContactForm({ source = 'home' }: ContactFormProps) {
  const [submittedState, setSubmittedState] = useState<{
    name: string;
    referenceId: string;
  } | null>(null);
  const [lastSubmittedPayload, setLastSubmittedPayload] = useState<ContactFormInput | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    control,
    formState: { errors },
  } = useForm<ContactFormRawValues, unknown, ContactFormInput>({
    resolver: zodResolver(contactFormSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      subject: 'Job Opportunity',
      message: '',
      consent: false,
      website: '',
      captchaToken: '',
      source,
    },
  });

  const watchedMessage = useWatch({ control, name: 'message' }) ?? '';
  const messageLength = watchedMessage.trim().length;
  const remainingMin = Math.max(0, CONTACT_MESSAGE_MIN_LENGTH - messageLength);

  const submitMutationFn = useCallback(
    (payload: ContactFormInput) =>
      apiClient.post<ContactSubmissionResult>(API_ROUTES.PUBLIC_CONTACT, payload),
    [],
  );

  const { trigger, isLoading, error } = useMutation<ContactSubmissionResult, ContactFormInput>(
    submitMutationFn,
    {
      successMessage: 'Message received! Thank you for reaching out.',
      onSuccess: (res, arg) => {
        setSubmittedState({ name: arg.name, referenceId: res.id });
        setLastSubmittedPayload(null);
        setCaptchaResetSignal((prev) => prev + 1);
      },
      onError: () => {
        setCaptchaResetSignal((prev) => prev + 1);
      },
    },
  );

  const onSubmit = async (values: ContactFormInput) => {
    setLastSubmittedPayload(values);
    await trigger({ ...values, source });
  };

  const handleRetry = async () => {
    if (!lastSubmittedPayload) return;
    await trigger({ ...lastSubmittedPayload, source });
  };

  const handleSendAnother = () => {
    setSubmittedState(null);
    reset({
      name: '',
      email: '',
      phone: '',
      subject: 'Job Opportunity',
      message: '',
      consent: false,
      website: '',
      captchaToken: '',
      source,
    });
  };

  if (submittedState) {
    return (
      <ContactSuccessCelebration
        senderName={submittedState.name}
        referenceId={submittedState.referenceId}
        onSendAnother={handleSendAnother}
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="surface-glass rounded-[var(--radius-xl)] p-6 sm:p-8 space-y-5"
    >
      {/* Hidden Honeypot Field for Bot Detection */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
      >
        <label htmlFor={`contact-website-${source}`}>Website</label>
        <input
          id={`contact-website-${source}`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register('website')}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-[var(--status-danger)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error.message}</span>
          </div>
          {lastSubmittedPayload && error.status !== 429 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRetry}
              isLoading={isLoading}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Full Name"
          htmlFor={`contact-name-${source}`}
          required
          error={errors.name?.message}
        >
          <Input
            id={`contact-name-${source}`}
            placeholder="Your full name"
            autoComplete="name"
            disabled={isLoading}
            hasError={Boolean(errors.name)}
            {...register('name')}
          />
        </FormField>

        <FormField
          label="Email Address"
          htmlFor={`contact-email-${source}`}
          required
          error={errors.email?.message}
        >
          <Input
            id={`contact-email-${source}`}
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            disabled={isLoading}
            hasError={Boolean(errors.email)}
            {...register('email')}
          />
        </FormField>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Phone"
          htmlFor={`contact-phone-${source}`}
          hint="Optional — helpful for scheduling a call"
          error={errors.phone?.message}
        >
          <Input
            id={`contact-phone-${source}`}
            type="tel"
            placeholder="+91 98765 43210"
            autoComplete="tel"
            disabled={isLoading}
            hasError={Boolean(errors.phone)}
            {...register('phone')}
          />
        </FormField>

        <FormField
          label="Subject"
          htmlFor={`contact-subject-${source}`}
          required
          error={errors.subject?.message}
        >
          <Select
            id={`contact-subject-${source}`}
            options={SUBJECT_OPTIONS}
            disabled={isLoading}
            hasError={Boolean(errors.subject)}
            {...register('subject')}
          />
        </FormField>
      </div>

      <FormField
        label="Message"
        htmlFor={`contact-message-${source}`}
        required
        error={errors.message?.message}
      >
        <Textarea
          id={`contact-message-${source}`}
          rows={5}
          placeholder="Tell me about the role, project scope, timeline, or question..."
          disabled={isLoading}
          hasError={Boolean(errors.message)}
          {...register('message')}
        />
        <div className="mt-1.5 flex items-center justify-between text-xs tabular-numerals">
          <span
            className={cn(
              remainingMin > 0 ? 'text-[var(--text-muted)]' : 'text-[var(--status-success)]',
            )}
          >
            {remainingMin > 0
              ? `${remainingMin} more character${remainingMin === 1 ? '' : 's'} required`
              : 'Minimum length met'}
          </span>
          <span
            className={cn(
              messageLength > CONTACT_MESSAGE_MAX_LENGTH
                ? 'font-medium text-[var(--status-danger)]'
                : 'text-[var(--text-muted)]',
            )}
          >
            {messageLength} / {CONTACT_MESSAGE_MAX_LENGTH}
          </span>
        </div>
      </FormField>

      {/* Optional Turnstile / hCaptcha widget (renders only when env flags are enabled) */}
      <ContactCaptchaWidget
        onTokenChange={(token) => setValue('captchaToken', token)}
        resetSignal={captchaResetSignal}
      />

      <div className="space-y-1.5">
        <label className="flex cursor-pointer items-start gap-3 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            disabled={isLoading}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-[var(--border-strong)] bg-[var(--bg-surface)] accent-[var(--accent-solid)]"
            {...register('consent')}
          />
          <span className="leading-snug">
            I agree to have my details stored solely so Abhishek Garg can respond to this inquiry.
          </span>
        </label>
        {errors.consent?.message && (
          <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
            {errors.consent.message}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="text-xs text-[var(--text-muted)]">
          Protected against spam · Replies sent to your email.
        </p>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isLoading}
          rightIcon={<Send className="h-4 w-4" />}
          className="w-full sm:w-auto"
        >
          {isLoading ? 'Sending message...' : 'Send Message'}
        </Button>
      </div>
    </form>
  );
}
