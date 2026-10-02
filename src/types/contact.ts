import type { z } from 'zod';
import type { contactFormSchema } from '@/lib/validators/contact';

export type ContactFormInput = z.infer<typeof contactFormSchema>;

export interface ContactSubmissionResult {
  id: string;
  receivedAt: string;
  confirmationSent: boolean;
  notificationSent: boolean;
}
