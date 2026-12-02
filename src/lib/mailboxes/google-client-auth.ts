'use client';

import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  GMAIL_DEFAULT_SCOPE,
  GMAIL_PERMANENT_DELETE_SCOPE,
} from '@/constants/mailboxes';

export interface MailboxSessionToken {
  email: string;
  displayName: string;
  avatarUrl: string;
  accessToken: string;
  scopes: string[];
  obtainedAtMs: number;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let isSigningIn = false;

/**
 * Strictly in-memory OAuth token store keyed by lowercase email.
 * Tokens are NEVER persisted in localStorage or sessionStorage and are cleared on sign-out.
 */
const memoryTokenStore = new Map<string, MailboxSessionToken>();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function resolveFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || firebaseConfig.apiKey,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || firebaseConfig.appId,
  };
}

function normalizeFirebaseAuthError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return new Error(
        'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains, or use Google OAuth (Offline Refresh).',
      );
    case 'auth/popup-blocked':
      return new Error('Sign-in popup was blocked by your browser. Allow popups and try again.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new Error('Google sign-in popup was closed before completing authorization.');
    case 'auth/operation-not-allowed':
      return new Error(
        'Google Sign-In is not enabled in Firebase Console → Authentication → Sign-in method.',
      );
    default:
      return err instanceof Error ? err : new Error('Unable to complete Google sign-in.');
  }
}

function getFirebaseAuthInstance(): Auth {
  if (cachedAuth) return cachedAuth;
  const config = resolveFirebaseConfig();
  if (!config.apiKey || !config.authDomain) {
    throw new Error('Firebase client auth configuration is missing.');
  }
  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(config);
  cachedAuth = getAuth(cachedApp);
  return cachedAuth;
}

/**
 * Subscribes to Firebase auth state and clears in-memory Gmail tokens when signed out.
 */
export function initMailboxGoogleAuth(onChange?: () => void): () => void {
  if (onChange) listeners.add(onChange);

  // Avoid loading external Google/Firebase scripts & iframes in the Network tab
  // unless Firebase has already been initialized in this session.
  if (getApps().length === 0) {
    return () => {
      if (onChange) listeners.delete(onChange);
    };
  }

  const auth = getFirebaseAuthInstance();
  const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningIn) {
      memoryTokenStore.clear();
      notifyListeners();
    }
  });

  return () => {
    if (onChange) listeners.delete(onChange);
    unsubscribeAuth();
  };
}

/**
 * Opens Google Sign-In popup with account chooser + offline consent parameters.
 * Requests gmail.modify by default and adds https://mail.google.com/ ONLY when explicitly opted in.
 */
export async function connectGmailWithPopup(options: {
  permanentDeleteOptIn: boolean;
  loginHint?: string;
}): Promise<MailboxSessionToken> {
  const auth = getFirebaseAuthInstance();
  const provider = new GoogleAuthProvider();

  const scopes = [GMAIL_DEFAULT_SCOPE];
  provider.addScope(GMAIL_DEFAULT_SCOPE);

  if (options.permanentDeleteOptIn) {
    scopes.push(GMAIL_PERMANENT_DELETE_SCOPE);
    provider.addScope(GMAIL_PERMANENT_DELETE_SCOPE);
  }

  provider.setCustomParameters({
    access_type: 'offline',
    prompt: 'select_account consent',
    ...(options.loginHint ? { login_hint: options.loginHint } : {}),
  });

  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return a Gmail access token. Please try again.');
    }

    const email = (result.user.email || '').trim().toLowerCase();
    if (!email) {
      throw new Error('Unable to read the Gmail address from the signed-in Google account.');
    }

    const entry: MailboxSessionToken = {
      email,
      displayName: result.user.displayName || email.split('@')[0] || 'Gmail Account',
      avatarUrl: result.user.photoURL || '',
      accessToken: credential.accessToken,
      scopes,
      obtainedAtMs: Date.now(),
    };

    memoryTokenStore.set(email, entry);
    notifyListeners();
    return entry;
  } catch (err) {
    throw normalizeFirebaseAuthError(err);
  } finally {
    isSigningIn = false;
  }
}

export function getInMemoryMailboxToken(email: string): string | null {
  return memoryTokenStore.get(email.trim().toLowerCase())?.accessToken ?? null;
}

export function hasInMemoryMailboxToken(email: string): boolean {
  return memoryTokenStore.has(email.trim().toLowerCase());
}

export function clearInMemoryMailboxToken(email: string): void {
  memoryTokenStore.delete(email.trim().toLowerCase());
  notifyListeners();
}

export async function signOutMailboxGoogleSession(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  await auth.signOut();
  memoryTokenStore.clear();
  notifyListeners();
}

/**
 * Builds request headers carrying the in-memory access tokens (keyed by email) to
 * server-side /api/admin/mailboxes/* routes without storing tokens in browser storage.
 */
export function buildMailboxAuthHeaders(targetEmails?: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [email, entry] of memoryTokenStore.entries()) {
    if (!targetEmails || targetEmails.includes(email)) {
      map[email] = entry.accessToken;
    }
  }
  const tokens = Object.values(map);
  if (tokens.length === 0) return {};

  const headers: Record<string, string> = {
    'X-Mailbox-Tokens': JSON.stringify(map),
  };
  if (tokens.length === 1) {
    headers.Authorization = `Bearer ${tokens[0]}`;
  }
  return headers;
}
