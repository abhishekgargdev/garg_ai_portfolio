import { NextRequest, NextResponse } from 'next/server';
import type { z } from 'zod';
import { ERROR_CODES } from '@/constants/errors';
import { AUTH_COOKIE_NAME } from '@/constants/routes';
import { verifyAdminSessionToken } from '@/lib/auth/session';
import { AppError, normalizeError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { hashIdentifier } from '@/lib/rateLimit';
import type { ApiEnvelope } from '@/types/api';
import type { AdminSessionPayload } from '@/types/auth';

export function ok<TData>(
  data: TData,
  meta: Record<string, unknown> | null = {},
  status = 200,
): NextResponse<ApiEnvelope<TData>> {
  return NextResponse.json(
    {
      success: true,
      data,
      error: null,
      meta: meta ?? {},
    },
    { status },
  );
}

export function fail(
  errorOrCode: AppError | string,
  messageOrMeta?: string | Record<string, unknown>,
  statusCode = 400,
  details?: Record<string, unknown>,
): NextResponse<ApiEnvelope<null>> {
  const err =
    errorOrCode instanceof AppError
      ? errorOrCode
      : new AppError(
          errorOrCode as AppError['code'],
          typeof messageOrMeta === 'string' ? messageOrMeta : 'Request failed',
          statusCode,
          details,
        );
  const meta =
    errorOrCode instanceof AppError && messageOrMeta && typeof messageOrMeta === 'object'
      ? messageOrMeta
      : {};

  return NextResponse.json(
    {
      success: false,
      data: null,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      meta,
    },
    { status: err.statusCode },
  );
}

export function handleApiError(
  err: unknown,
  context?: Record<string, unknown>,
): NextResponse<ApiEnvelope<null>> {
  const normalized = normalizeError(err);
  if (normalized.statusCode >= 500) {
    logger.error('API route error', { ...context, error: normalized.message });
  }
  return fail(normalized);
}

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export function parsePagination(req: NextRequest, defaultLimit = 20): PaginationParams {
  const rawPage = Number(req.nextUrl.searchParams.get('page') ?? 1);
  const rawLimit = Number(req.nextUrl.searchParams.get('limit') ?? defaultLimit);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

export function buildPaginationMeta(total: number, pagination: PaginationParams) {
  const totalPages = Math.max(1, Math.ceil(total / pagination.limit));
  return {
    total,
    page: pagination.page,
    limit: pagination.limit,
    totalPages,
    hasNext: pagination.page < totalPages,
    hasPrev: pagination.page > 1,
  };
}

export function withValidation<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  handler: (req: NextRequest, body: z.infer<TSchema>) => Promise<NextResponse>,
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      const raw = await req.json();
      const parsed = schema.parse(raw);
      return await handler(req, parsed);
    } catch (err) {
      return handleApiError(err, { path: req.nextUrl.pathname, method: req.method });
    }
  };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

function assertSameOriginIfMutating(req: NextRequest): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const origin = req.headers.get('origin');
  if (!origin) return;

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!host) return;

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Cross-origin mutation request rejected.',
        403,
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(ERROR_CODES.FORBIDDEN, 'Invalid request origin.', 403);
  }
}

export interface RouteContext<TParams = Record<string, string>> {
  params: TParams;
}

export interface AdminRouteContext<TParams = Record<string, string>> {
  params: TParams;
  session: AdminSessionPayload;
  actor: {
    email: string;
    ipHash: string;
    userAgent: string;
  };
}

export function withHandler<TParams = Record<string, string>>(
  handler: (
    req: NextRequest,
    context: RouteContext<TParams>,
  ) => Promise<NextResponse>,
) {
  return async (
    req: NextRequest,
    rawContext: { params: Promise<TParams> },
  ): Promise<NextResponse> => {
    try {
      const params = await rawContext.params;
      return await handler(req, { params });
    } catch (err) {
      return handleApiError(err, { path: req.nextUrl.pathname, method: req.method });
    }
  };
}

export function withAdmin<TParams = Record<string, string>>(
  handler: (
    req: NextRequest,
    context: AdminRouteContext<TParams>,
  ) => Promise<NextResponse>,
) {
  return async (
    req: NextRequest,
    rawContext: { params: Promise<TParams> },
  ): Promise<NextResponse> => {
    try {
      assertSameOriginIfMutating(req);
      const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
      const session = await verifyAdminSessionToken(token);
      if (!session) {
        return fail(
          new AppError(ERROR_CODES.UNAUTHORIZED, 'Admin authentication required', 401),
        );
      }

      const params = await rawContext.params;
      const ipHash = hashIdentifier(getClientIp(req));
      const userAgent = (req.headers.get('user-agent') ?? '').slice(0, 300);

      const response = await handler(req, {
        params,
        session,
        actor: {
          email: session.email,
          ipHash,
          userAgent,
        },
      });
      response.headers.set('Cache-Control', 'no-store');
      return response;
    } catch (err) {
      return handleApiError(err, { path: req.nextUrl.pathname, method: req.method });
    }
  };
}
