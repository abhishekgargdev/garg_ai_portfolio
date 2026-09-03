import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';

const AES_ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

function deriveKeyBuffer(seed: string): Buffer {
  return crypto.createHash('sha256').update(seed).digest();
}

function getEncryptionKeyBuffer(): Buffer {
  const { ENCRYPTION_KEY, JWT_SECRET, ADMIN_PASSWORD, NODE_ENV } = getEnv();
  const seed =
    ENCRYPTION_KEY ||
    JWT_SECRET ||
    (NODE_ENV === 'production' ? '' : `local-dev-enc:${ADMIN_PASSWORD || 'ag-linkedin'}`);

  if (!seed) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'ENCRYPTION_KEY or JWT_SECRET must be set to encrypt OAuth tokens.',
      500,
    );
  }

  return deriveKeyBuffer(seed);
}

function getPreviousEncryptionKeyBuffer(): Buffer | null {
  const { ENCRYPTION_KEY_PREVIOUS } = getEnv();
  if (!ENCRYPTION_KEY_PREVIOUS) return null;
  return deriveKeyBuffer(ENCRYPTION_KEY_PREVIOUS);
}

/**
 * Returns the active encryption key version for newly encrypted token records.
 */
export function getCurrentTokenVersion(): number {
  return getEnv().ENCRYPTION_KEY_VERSION || 1;
}

/**
 * Encrypts plaintext using an explicit key seed (used by key rotation scripts and tests).
 * Output format: base64(iv).base64(authTag).base64(ciphertext)
 */
export function encryptSecretWithKey(plaintext: string, keySeed: string): string {
  if (!keySeed) {
    throw new AppError(ERROR_CODES.CONFIG_MISSING, 'Encryption key seed is required.', 500);
  }
  const key = deriveKeyBuffer(keySeed);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${authTag.toString('base64')}.${encrypted.toString('base64')}`;
}

/**
 * Decrypts an AES-256-GCM payload using an explicit key seed.
 */
export function decryptSecretWithKey(payload: string, keySeed: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Encrypted token payload is malformed.', 500);
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKeyBuffer(keySeed);
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const encrypted = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

function decryptWithBuffer(payload: string, key: Buffer): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Encrypted token payload is malformed.', 500);
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const encrypted = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Encrypts sensitive secrets (e.g. OAuth access/refresh tokens) with AES-256-GCM.
 * Output format: base64(iv).base64(authTag).base64(ciphertext)
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${authTag.toString('base64')}.${encrypted.toString('base64')}`;
}

/**
 * Decrypts an AES-256-GCM secret payload produced by encryptSecret().
 * Automatically falls back to ENCRYPTION_KEY_PREVIOUS during zero-downtime key rotations.
 */
export function decryptSecret(payload: string): string {
  const primaryKey = getEncryptionKeyBuffer();
  try {
    return decryptWithBuffer(payload, primaryKey);
  } catch (primaryErr) {
    const previousKey = getPreviousEncryptionKeyBuffer();
    if (!previousKey) {
      throw primaryErr;
    }
    return decryptWithBuffer(payload, previousKey);
  }
}

export const encrypt = encryptSecret;
export const decrypt = decryptSecret;

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

/**
 * Generates an RFC 7636 PKCE verifier and S256 challenge pair for OAuth 2.0 flows.
 */
export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
} {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256',
  };
}

/**
 * Generates a high-entropy OAuth CSRF state key.
 */
export function generateOAuthStateId(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Strips any accidental bearer/token strings from provider errors before persisting or returning.
 */
export function sanitizeErrorMessage(raw: string, maxLength = 320): string {
  const cleaned = raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(
      /(access_token|refresh_token|client_secret|id_token|code_verifier)["']?\s*[:=]\s*["']?[^"'\s,&}]+/gi,
      '$1=[REDACTED]',
    )
    .replace(/ya29\.[A-Za-z0-9\-_]+/g, '[REDACTED_GOOGLE_TOKEN]')
    .replace(/1\/\/[A-Za-z0-9\-_]+/g, '[REDACTED_REFRESH_TOKEN]')
    .replace(/AQ[A-Za-z0-9\-_]{24,}/g, '[REDACTED_LINKEDIN_TOKEN]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Provider request failed.';
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}

export interface SignedOAuthStatePayload {
  nonce: string;
  email: string;
  redirectUri: string;
  exp: number;
}

/**
 * Signs a short-lived HMAC-SHA256 OAuth state token so CSRF verification works reliably
 * across popup windows even inside cross-origin preview iframes.
 */
export function signOAuthState(payload: Omit<SignedOAuthStatePayload, 'nonce' | 'exp'>): string {
  const full: SignedOAuthStatePayload = {
    nonce: crypto.randomBytes(12).toString('hex'),
    email: payload.email,
    redirectUri: payload.redirectUri,
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEncryptionKeyBuffer())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verifies an HMAC-signed OAuth state token and enforces expiration.
 */
export function verifyOAuthState(state: string): SignedOAuthStatePayload {
  const parts = state.split('.');
  if (parts.length !== 2) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid OAuth state parameter.', 400);
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getEncryptionKeyBuffer())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'OAuth state signature verification failed.', 400);
  }

  const parsed = JSON.parse(
    Buffer.from(encoded, 'base64url').toString('utf8'),
  ) as SignedOAuthStatePayload;
  if (!parsed.exp || parsed.exp < Date.now()) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'OAuth state expired. Please retry connecting.', 400);
  }
  return parsed;
}

/**
 * Validates that a remote URL is a public HTTPS endpoint (blocks SSRF against localhost,
 * link-local metadata endpoints, and private RFC1918 networks).
 */
export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
