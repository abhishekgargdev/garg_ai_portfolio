import crypto from 'node:crypto';
import type { ContactQueryStatusValue, ContactSubjectValue } from '@/constants/contact';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { QueryModel } from '@/models/query.model';
import { queryRepository } from '@/repositories/query.repository';

export interface CreateContactQueryInput {
  name: string;
  email: string;
  phone: string;
  subject: ContactSubjectValue;
  message: string;
  status: ContactQueryStatusValue;
  source: 'home' | 'contact-page' | 'chatbot';
  conversationId?: string | null;
  ipHash: string;
  userAgent: string;
  spamScore: number;
}

export const contactRepository = {
  async createQuery(input: CreateContactQueryInput): Promise<{ id: string; createdAt: string }> {
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const id = `qry-${crypto.randomUUID().slice(0, 8)}`;
      queryRepository.recordEphemeralQuery({
        id,
        name: input.name,
        email: input.email,
        phone: input.phone,
        subject: input.subject,
        message: input.message,
        status: input.status,
        starred: false,
        tags: [],
        notes: '',
        replies: [],
        blocked: false,
        readAt: null,
        source: input.source,
        conversationId: input.conversationId ?? null,
        spamScore: input.spamScore,
        createdAt: now,
        updatedAt: now,
      });
      return { id, createdAt: now };
    }

    await connectDB();
    const doc = await QueryModel.create({
      ...input,
      starred: false,
      tags: [],
      notes: '',
      replies: [],
      blocked: false,
      readAt: null,
    });

    return {
      id: String(doc._id),
      createdAt:
        doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    };
  },
};
