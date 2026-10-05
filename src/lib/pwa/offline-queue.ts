'use client';

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { API_ROUTES } from '@/constants/routes';

export interface QueuedContactSubmission {
  idempotencyKey: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  website?: string;
  queuedAt: string;
  attempts: number;
}

interface OfflineQueueDbSchema extends DBSchema {
  contactQueue: {
    key: string;
    value: QueuedContactSubmission;
  };
}

const DB_NAME = 'ag-portfolio-offline-v1';
const STORE_NAME = 'contactQueue';

let dbPromise: Promise<IDBPDatabase<OfflineQueueDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<OfflineQueueDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<OfflineQueueDbSchema>(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'idempotencyKey' });
        }
      },
    });
  }
  return dbPromise;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `contact-${crypto.randomUUID()}`;
  }
  return `contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueContactSubmission(
  payload: Omit<QueuedContactSubmission, 'queuedAt' | 'attempts' | 'idempotencyKey'> & {
    idempotencyKey?: string;
  },
): Promise<QueuedContactSubmission> {
  const entry: QueuedContactSubmission = {
    ...payload,
    idempotencyKey: payload.idempotencyKey || generateIdempotencyKey(),
    queuedAt: new Date().toISOString(),
    attempts: 0,
  };
  const db = await getDb();
  await db.put(STORE_NAME, entry);

  // Request Background Sync if supported
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const syncReg = reg as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (syncReg.sync) {
        await syncReg.sync.register('contact-queue-sync');
      }
    } catch {
      // Fallback: flushed automatically on online event
    }
  }

  return entry;
}

export async function listQueuedContactSubmissions(): Promise<QueuedContactSubmission[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await getDb();
  return db.getAll(STORE_NAME);
}

export async function removeQueuedContactSubmission(idempotencyKey: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.delete(STORE_NAME, idempotencyKey);
}

export async function flushQueuedContactSubmissions(): Promise<{
  sent: number;
  failed: number;
  remaining: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const items = await listQueuedContactSubmissions().catch(() => []);
    return { sent: 0, failed: 0, remaining: items.length };
  }

  const items = await listQueuedContactSubmissions().catch(() => []);
  if (items.length === 0) return { sent: 0, failed: 0, remaining: 0 };

  let sent = 0;
  let failed = 0;
  const db = await getDb();

  for (const item of items) {
    try {
      const res = await fetch(API_ROUTES.PUBLIC_CONTACT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: item.name,
          email: item.email,
          phone: item.phone || '',
          subject: item.subject || 'General Inquiry',
          message: item.message,
          website: item.website || '',
          source: 'home',
          idempotencyKey: item.idempotencyKey,
        }),
      });

      if (res.ok || res.status === 400 || res.status === 422) {
        // Sent successfully (or permanent validation error) -> remove from queue
        await db.delete(STORE_NAME, item.idempotencyKey);
        if (res.ok) sent += 1;
        else failed += 1;
      } else {
        failed += 1;
        await db.put(STORE_NAME, { ...item, attempts: item.attempts + 1 });
      }
    } catch {
      failed += 1;
      await db.put(STORE_NAME, { ...item, attempts: item.attempts + 1 });
    }
  }

  const remainingItems = await db.getAll(STORE_NAME);
  return { sent, failed, remaining: remainingItems.length };
}
