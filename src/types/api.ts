export interface ApiErrorShape {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiEnvelope<TData = unknown> {
  success: boolean;
  data: TData | null;
  error: ApiErrorShape | null;
  meta: Record<string, unknown>;
}

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}
