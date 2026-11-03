import type { z } from 'zod';
import type {
  connectedAccountDtoSchema,
  connectedAccountPatchSchema,
  connectionHealthSummarySchema,
  connectionsOverviewResponseSchema,
  cronRunHistoryItemSchema,
  cronTaskResultSchema,
  googleOAuthStartQuerySchema,
  linkedinOAuthStartQuerySchema,
  runDailyJobBodySchema,
  tokenHealthCheckSummarySchema,
} from '@/lib/validators/connections';

export type ConnectedAccountDto = z.infer<typeof connectedAccountDtoSchema>;
export type ConnectedAccountPatchInput = z.infer<typeof connectedAccountPatchSchema>;
export type GoogleOAuthStartQuery = z.infer<typeof googleOAuthStartQuerySchema>;
export type LinkedinOAuthStartQuery = z.infer<typeof linkedinOAuthStartQuerySchema>;
export type RunDailyJobBody = z.infer<typeof runDailyJobBodySchema>;
export type CronTaskResult = z.infer<typeof cronTaskResultSchema>;
export type CronRunHistoryItem = z.infer<typeof cronRunHistoryItemSchema>;
export type ConnectionHealthSummary = z.infer<typeof connectionHealthSummarySchema>;
export type ConnectionsOverviewData = z.infer<typeof connectionsOverviewResponseSchema>;
export type TokenHealthCheckSummary = z.infer<typeof tokenHealthCheckSummarySchema>;
