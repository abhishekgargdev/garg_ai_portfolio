import type { ApiEnvelope } from '@/types/api';

export class HttpClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'HttpClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface HttpRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;

let activeApiCount = 0;
const apiActivityListeners = new Set<(activeCount: number) => void>();

function notifyApiActivity(): void {
  for (const listener of apiActivityListeners) {
    listener(activeApiCount);
  }
}

export function getActiveApiCount(): number {
  return activeApiCount;
}

export function subscribeApiActivity(listener: (activeCount: number) => void): () => void {
  apiActivityListeners.add(listener);
  return () => {
    apiActivityListeners.delete(listener);
  };
}

/**
 * Typed fetch wrapper enforcing timeout, abort signal propagation, automatic GET retries,
 * and unwrapping of the standard { success, data, error, meta } API envelope.
 */
export async function httpRequest<TData>(
  url: string,
  options: HttpRequestOptions = {},
): Promise<ApiEnvelope<TData> & { data: TData }> {
  const method = (options.method ?? 'GET').toUpperCase();
  const maxRetries = options.retries ?? (method === 'GET' ? 2 : 0);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  activeApiCount += 1;
  notifyApiActivity();

  let lastError: unknown;

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const headers = new Headers(options.headers);
        let body: BodyInit | undefined;

        if (options.body instanceof FormData) {
          body = options.body;
        } else if (options.body !== undefined) {
          headers.set('Content-Type', 'application/json');
          body = JSON.stringify(options.body);
        }

        const response = await fetch(url, {
          ...options,
          method,
          headers,
          body,
          cache: options.cache ?? (method === 'GET' ? 'no-store' : undefined),
          credentials: 'same-origin',
          signal: options.signal ?? controller.signal,
        });

        clearTimeout(timer);

        const contentType = response.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          if (!response.ok) {
            throw new HttpClientError(`Request failed (${response.status})`, response.status);
          }
          return {
            success: true,
            data: undefined as TData,
            error: null,
            meta: {},
          };
        }

        const envelope = (await response.json()) as ApiEnvelope<TData>;
        if (!response.ok || !envelope.success) {
          throw new HttpClientError(
            envelope.error?.message || `Request failed (${response.status})`,
            response.status,
            envelope.error?.code || 'API_ERROR',
            envelope.error?.details,
          );
        }

        return envelope as ApiEnvelope<TData> & { data: TData };
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        const isRetryable =
          method === 'GET' &&
          attempt < maxRetries &&
          !(err instanceof HttpClientError && err.status >= 400 && err.status < 500);
        if (!isRetryable) break;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }

    if (lastError instanceof HttpClientError) throw lastError;
    if (lastError instanceof Error && lastError.name === 'AbortError') {
      throw new HttpClientError('Request timed out. Please try again.', 408, 'TIMEOUT');
    }
    throw new HttpClientError(
      lastError instanceof Error ? lastError.message : 'Network error occurred',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    activeApiCount = Math.max(0, activeApiCount - 1);
    notifyApiActivity();
  }
}

const HTTP_OPTION_KEYS = new Set([
  'method',
  'headers',
  'body',
  'timeoutMs',
  'retries',
  'signal',
  'cache',
  'credentials',
  'mode',
  'redirect',
  'referrer',
  'referrerPolicy',
  'integrity',
  'keepalive',
]);

function isHttpOptions(value: unknown): value is HttpRequestOptions {
  if (!value || typeof value !== 'object' || value instanceof FormData) return false;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((k) => HTTP_OPTION_KEYS.has(k));
}

export const http = {
  get: <TData>(url: string, options?: HttpRequestOptions) =>
    httpRequest<TData>(url, { ...options, method: 'GET' }),
  post: <TData>(url: string, body?: unknown, options?: HttpRequestOptions) =>
    httpRequest<TData>(url, { ...options, method: 'POST', body }),
  put: <TData>(url: string, body?: unknown, options?: HttpRequestOptions) =>
    httpRequest<TData>(url, { ...options, method: 'PUT', body }),
  patch: <TData>(url: string, body?: unknown, options?: HttpRequestOptions) =>
    httpRequest<TData>(url, { ...options, method: 'PATCH', body }),
  delete: <TData>(
    url: string,
    bodyOrOptions?: HttpRequestOptions | Record<string, unknown>,
    options?: HttpRequestOptions,
  ) => {
    if (bodyOrOptions && !options && !isHttpOptions(bodyOrOptions)) {
      return httpRequest<TData>(url, { method: 'DELETE', body: bodyOrOptions });
    }
    return httpRequest<TData>(url, {
      ...(options ?? (bodyOrOptions as HttpRequestOptions | undefined)),
      method: 'DELETE',
    });
  },
};

export const apiClient = http;
