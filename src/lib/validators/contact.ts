import { z } from 'zod';
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  CONTACT_SUBJECTS,
} from '@/constants/contact';

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(160),
  phone: z.string().trim().max(32).optional().default(''),
  subject: z.enum(CONTACT_SUBJECTS),
  message: z
    .string()
    .trim()
    .min(CONTACT_MESSAGE_MIN_LENGTH, `Message must be at least ${CONTACT_MESSAGE_MIN_LENGTH} characters`)
    .max(CONTACT_MESSAGE_MAX_LENGTH),
  website: z.string().max(120).optional().default(''),
  consent: z.boolean().optional().default(true),
  source: z.enum(['home', 'contact-page', 'chatbot']).default('home'),
  conversationId: z.string().trim().max(120).optional().nullable(),
  captchaToken: z.string().max(2048).optional().default(''),
  idempotencyKey: z.string().trim().max(120).optional().default(''),
});
