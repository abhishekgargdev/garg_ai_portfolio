'use client';

import { useCallback, useEffect, useState } from 'react';
import useSWR, { type KeyedMutator, type MutatorOptions, type SWRConfiguration } from 'swr';
import {
  getActiveApiCount,
  http,
  HttpClientError,
  subscribeApiActivity,
  type HttpRequestOptions,
} from '@/lib/http';
import type { ApiEnvelope } from '@/types/api';

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext?: boolean;
    hasPrev?: boolean;
  };
  [key: string]: unknown;
}

export interface EnvelopeResult<TData> {
  data: TData;
  meta: ApiMeta | null;
}

const envelopeFetcher = async <TData,>(url: string): Promise<EnvelopeResult<TData>> => {
  const res = await http.get<TData>(url);
  return {
    data: res.data,
    meta: (res.meta as ApiMeta) ?? null,
  };
};

export interface UseApiConfig<TData>
  extends Omit<SWRConfiguration<EnvelopeResult<TData>, HttpClientError>, 'fallbackData'> {
  silentError?: boolean;
  fallbackData?: EnvelopeResult<TData> | TData;
}

type FlexibleMutateResult<TData> = TData | EnvelopeResult<TData> | undefined;

type FlexibleMutateInput<TData> =
  | FlexibleMutateResult<TData>
  | Promise<FlexibleMutateResult<TData>>
  | ((current?: TData) => FlexibleMutateResult<TData> | Promise<FlexibleMutateResult<TData>>);

function isEnvelopeResult<TData>(val: unknown): val is EnvelopeResult<TData> {
  return (
    typeof val === 'object' &&
    val !== null &&
    'data' in val &&
    'meta' in val &&
    Object.keys(val).length === 2
  );
}

/**
 * SWR-powered GET data hook exposing data, meta, loading, validation, error, and mutate controls.
 */
export function useApi<TData>(key: string | null, config?: UseApiConfig<TData>) {
  const { silentError: _silentError, fallbackData: rawFallback, ...swrConfig } = config ?? {};
  void _silentError;

  const fallbackData: EnvelopeResult<TData> | undefined =
    rawFallback === undefined
      ? undefined
      : isEnvelopeResult<TData>(rawFallback)
        ? rawFallback
        : { data: rawFallback, meta: null };

  const swr = useSWR<EnvelopeResult<TData>, HttpClientError>(key, envelopeFetcher<TData>, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    ...swrConfig,
    ...(fallbackData !== undefined ? { fallbackData } : {}),
  });

  const mutate = useCallback(
    async (
      next?: FlexibleMutateInput<TData>,
      opts?: boolean | MutatorOptions<EnvelopeResult<TData>>,
    ): Promise<EnvelopeResult<TData> | undefined> => {
      if (next === undefined) {
        return swr.mutate(undefined, opts);
      }
      if (typeof next === 'function') {
        const fn = next as (
          current?: TData,
        ) => FlexibleMutateResult<TData> | Promise<FlexibleMutateResult<TData>>;
        return swr.mutate(
          async (prev) => {
            const out = await fn(prev?.data);
            if (out === undefined) return undefined;
            return isEnvelopeResult<TData>(out) ? out : { data: out, meta: prev?.meta ?? null };
          },
          opts,
        );
      }
      const resolved = await next;
      if (resolved === undefined) return swr.mutate(undefined, opts);
      const wrapped: EnvelopeResult<TData> = isEnvelopeResult<TData>(resolved)
        ? resolved
        : { data: resolved, meta: swr.data?.meta ?? null };
      return swr.mutate(wrapped, opts);
    },
    [swr],
  );

  return {
    data: swr.data?.data,
    meta: swr.data?.meta ?? null,
    error: swr.error ?? null,
    isLoading: swr.isLoading,
    isValidating: swr.isValidating,
    mutate: mutate as unknown as KeyedMutator<TData> & typeof mutate,
  };
}

export interface UseMutationOptions<TData, TVars = unknown> {
  silentError?: boolean;
  successMessage?: string;
  onSuccess?: (data: TData, vars: TVars) => void;
  onError?: (error: HttpClientError) => void;
}

type MutationFn<TData, TVars> = (
  vars: TVars,
) => Promise<ApiEnvelope<TData> | (ApiEnvelope<TData> & { data: TData }) | TData>;

export function useMutation<TData, TVars = void>(
  mutationFn: MutationFn<TData, TVars>,
  options?: UseMutationOptions<TData, TVars>,
): {
  trigger: (vars: TVars) => Promise<TData | null>;
  isLoading: boolean;
  error: HttpClientError | null;
};
export function useMutation<TData, TBody = unknown>(
  method: 'POST' | 'PATCH' | 'DELETE',
  options?: UseMutationOptions<TData, TBody>,
): {
  trigger: (url: string, body?: TBody, reqOptions?: HttpRequestOptions) => Promise<TData | null>;
  isLoading: boolean;
  error: HttpClientError | null;
};
/**
 * Async mutation hook supporting either a custom mutation function or HTTP method shorthand.
 */
export function useMutation<TData, TVars = unknown>(
  methodOrFn: 'POST' | 'PATCH' | 'DELETE' | MutationFn<TData, TVars>,
  options?: UseMutationOptions<TData, TVars>,
) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<HttpClientError | null>(null);

  const trigger = useCallback(
    async (
      firstArg: string | TVars,
      body?: unknown,
      reqOptions?: HttpRequestOptions,
    ): Promise<TData | null> => {
      setIsLoading(true);
      setError(null);
      try {
        let resultData: TData;
        if (typeof methodOrFn === 'function') {
          const raw = await methodOrFn(firstArg as TVars);
          if (typeof raw === 'object' && raw !== null && 'success' in raw && 'data' in raw) {
            resultData = (raw as ApiEnvelope<TData>).data as TData;
          } else {
            resultData = raw as TData;
          }
          options?.onSuccess?.(resultData, firstArg as TVars);
        } else {
          const url = firstArg as string;
          const res =
            methodOrFn === 'POST'
              ? await http.post<TData>(url, body, reqOptions)
              : methodOrFn === 'PATCH'
                ? await http.patch<TData>(url, body, reqOptions)
                : await http.delete<TData>(url, reqOptions);
          resultData = res.data;
          options?.onSuccess?.(resultData, body as TVars);
        }
        return resultData;
      } catch (err) {
        const normalized =
          err instanceof HttpClientError
            ? err
            : new HttpClientError(
                err instanceof Error ? err.message : 'Request failed',
                0,
                'UNKNOWN_ERROR',
              );
        setError(normalized);
        options?.onError?.(normalized);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [methodOrFn, options],
  );

  return { trigger, isLoading, error };
}

/**
 * Subscribes to global in-flight HTTP/API request activity.
 */
export function useApiActivity(): { activeCount: number; isLoading: boolean } {
  const [activeCount, setActiveCount] = useState(() => getActiveApiCount());

  useEffect(() => {
    setActiveCount(getActiveApiCount());
    return subscribeApiActivity(setActiveCount);
  }, []);

  return { activeCount, isLoading: activeCount > 0 };
}
