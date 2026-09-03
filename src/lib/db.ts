import mongoose from 'mongoose';
import { getEnv } from '@/config/env';

declare global {
  var __mongooseConnPromise: Promise<typeof mongoose> | null | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getEnv().MONGODB_URI);
}

/**
 * Reuses a global Mongoose connection promise across hot reloads and serverless invocations.
 */
export async function connectDB(): Promise<typeof mongoose> {
  const uri = getEnv().MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured');
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (!globalThis.__mongooseConnPromise) {
    globalThis.__mongooseConnPromise = mongoose.connect(uri, {
      bufferCommands: false,
      maxPoolSize: 10,
    });
  }
  return globalThis.__mongooseConnPromise;
}
