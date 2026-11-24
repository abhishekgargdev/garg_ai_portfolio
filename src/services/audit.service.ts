import { AUDIT_RETENTION_DAYS } from '@/constants/system';
import { computeObjectDiff } from '@/lib/system/helpers';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import type { AuditLogListItemDto, AuditQueryInput } from '@/types/system';

export const auditService = {
  async listLogs(query: AuditQueryInput): Promise<{
    items: AuditLogListItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    retentionDays: number;
    availableActions: string[];
    availableEntities: string[];
  }> {
    const result = await auditLogRepository.listFiltered(query);
    const items: AuditLogListItemDto[] = result.items.map((entry) => ({
      ...entry,
      diffs: computeObjectDiff(entry.before, entry.after),
    }));

    const totalPages = Math.max(1, Math.ceil(result.total / query.limit));

    return {
      items,
      total: result.total,
      page: query.page,
      limit: query.limit,
      totalPages,
      retentionDays: AUDIT_RETENTION_DAYS,
      availableActions: result.availableActions,
      availableEntities: result.availableEntities,
    };
  },
};
