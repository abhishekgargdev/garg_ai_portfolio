import type {
  CleanupRuleConditions,
  CleanupRuleCreateInput,
  CleanupRuleRecord,
  MailboxMessageSummary,
  MailboxMessagesQueryInput,
} from '@/types/mailboxes';

function quoteGmailTerm(term: string): string {
  const cleaned = term.replace(/["\r\n]/g, '').trim();
  if (!cleaned) return '';
  return /\s/.test(cleaned) ? `"${cleaned}"` : cleaned;
}

/**
 * Builds a Gmail search query string from structured CleanupRule conditions while
 * always excluding Trash/Spam and encoding allow-list + starred/important exclusions.
 */
export function buildGmailQueryFromRule(conditions: CleanupRuleConditions): string {
  const parts: string[] = ['-in:trash', '-in:spam'];

  if (conditions.categories.length > 0) {
    const catExpr = conditions.categories
      .map((cat) => `category:${cat}`)
      .join(' OR ');
    parts.push(conditions.categories.length > 1 ? `(${catExpr})` : catExpr);
  }

  const fromTerms: string[] = [];
  for (const domain of conditions.fromDomains) {
    const clean = domain.trim().replace(/^@/, '').toLowerCase();
    if (clean) fromTerms.push(`from:@${clean}`);
  }
  for (const sender of conditions.fromContains) {
    const q = quoteGmailTerm(sender);
    if (q) fromTerms.push(`from:${q}`);
  }
  if (fromTerms.length > 0) {
    parts.push(fromTerms.length > 1 ? `(${fromTerms.join(' OR ')})` : fromTerms[0]);
  }

  if (conditions.subjectContains.length > 0) {
    const subjTerms = conditions.subjectContains
      .map((s) => {
        const q = quoteGmailTerm(s);
        return q ? `subject:${q}` : '';
      })
      .filter(Boolean);
    if (subjTerms.length > 0) {
      parts.push(subjTerms.length > 1 ? `(${subjTerms.join(' OR ')})` : subjTerms[0]);
    }
  }

  for (const label of conditions.hasLabel) {
    const q = quoteGmailTerm(label);
    if (q) parts.push(`label:${q}`);
  }

  if (conditions.olderThanDays > 0) {
    parts.push(`older_than:${conditions.olderThanDays}d`);
  }

  if (conditions.unreadOnly) {
    parts.push('is:unread');
  }

  if (conditions.excludeStarred) {
    parts.push('-is:starred');
  }

  if (conditions.excludeImportant) {
    parts.push('-is:important');
  }

  for (const allowed of conditions.excludeSenders) {
    const q = quoteGmailTerm(allowed);
    if (q) parts.push(`-from:${q}`);
  }

  return parts.join(' ');
}

/**
 * Builds a Gmail search query for the unified inbox combining user Gmail syntax
 * passthrough with quick filter toggles.
 */
export function buildUnifiedInboxGmailQuery(
  filters: Pick<
    MailboxMessagesQueryInput,
    'q' | 'unreadOnly' | 'hasAttachment' | 'category' | 'olderThanDays' | 'sender'
  >,
): string {
  const parts: string[] = [];
  if (filters.q.trim()) {
    parts.push(filters.q.trim());
  }
  if (filters.unreadOnly) {
    parts.push('is:unread');
  }
  if (filters.hasAttachment) {
    parts.push('has:attachment');
  }
  if (filters.category && filters.category !== 'all') {
    parts.push(`category:${filters.category}`);
  }
  if (filters.olderThanDays > 0) {
    parts.push(`older_than:${filters.olderThanDays}d`);
  }
  if (filters.sender.trim()) {
    const q = quoteGmailTerm(filters.sender);
    if (q) parts.push(`from:${q}`);
  }
  return parts.join(' ');
}

/**
 * Generates a human-readable plain-language explanation of what a cleanup rule will do.
 */
export function describeCleanupRule(
  rule: Pick<CleanupRuleCreateInput | CleanupRuleRecord, 'action' | 'conditions' | 'maxPerRun' | 'dryRun'>,
): string {
  const { conditions } = rule;
  const verb = rule.action === 'delete' ? 'Permanently delete' : 'Trash';
  const unreadPrefix = conditions.unreadOnly ? 'unread ' : '';
  const catText =
    conditions.categories.length > 0
      ? `${conditions.categories.join(' / ')} `
      : '';

  const qualifiers: string[] = [];
  if (conditions.fromDomains.length > 0) {
    const preview = conditions.fromDomains.slice(0, 3).join(', ');
    const more = conditions.fromDomains.length > 3 ? ` +${conditions.fromDomains.length - 3} more` : '';
    qualifiers.push(`from domains (${preview}${more})`);
  }
  if (conditions.fromContains.length > 0) {
    qualifiers.push(`from senders matching "${conditions.fromContains.slice(0, 2).join('", "')}"`);
  }
  if (conditions.subjectContains.length > 0) {
    qualifiers.push(`with subject containing "${conditions.subjectContains.slice(0, 2).join('", "')}"`);
  }
  if (conditions.hasLabel.length > 0) {
    qualifiers.push(`labeled ${conditions.hasLabel.join(', ')}`);
  }
  if (conditions.olderThanDays > 0) {
    qualifiers.push(`older than ${conditions.olderThanDays} day${conditions.olderThanDays === 1 ? '' : 's'}`);
  }

  const safetyNotes: string[] = [];
  if (conditions.excludeStarred) safetyNotes.push('starred');
  if (conditions.excludeImportant) safetyNotes.push('important');
  if (conditions.excludeSenders.length > 0) {
    safetyNotes.push(`${conditions.excludeSenders.length} allow-listed sender${conditions.excludeSenders.length === 1 ? '' : 's'}`);
  }

  const base = `${verb} ${unreadPrefix}${catText}emails${qualifiers.length > 0 ? ` ${qualifiers.join(' ')}` : ''}`.trim();
  const safetyClause =
    safetyNotes.length > 0 ? ` · keeps ${safetyNotes.join(', ')}` : '';
  const modeClause = rule.dryRun ? ' · dry-run' : '';

  return `${base}${safetyClause} · max ${rule.maxPerRun}/run${modeClause}`;
}

/**
 * Post-fetch safety filter enforcing that the allow-list ALWAYS wins and starred/important
 * emails are never trashed or deleted even if Gmail search indexing lags behind.
 */
export function filterMessagesBySafetyGuards(
  messages: MailboxMessageSummary[],
  conditions: CleanupRuleConditions,
): { eligible: MailboxMessageSummary[]; skippedBySafety: number } {
  const allowList = conditions.excludeSenders
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const eligible: MailboxMessageSummary[] = [];
  let skippedBySafety = 0;

  for (const msg of messages) {
    if (conditions.excludeStarred && (msg.starred || msg.labelIds.includes('STARRED'))) {
      skippedBySafety += 1;
      continue;
    }
    if (conditions.excludeImportant && (msg.important || msg.labelIds.includes('IMPORTANT'))) {
      skippedBySafety += 1;
      continue;
    }
    const senderHaystack = `${msg.from} ${msg.fromEmail}`.toLowerCase();
    const isAllowListed = allowList.some((allowed) => senderHaystack.includes(allowed));
    if (isAllowListed) {
      skippedBySafety += 1;
      continue;
    }

    eligible.push(msg);
  }

  return { eligible, skippedBySafety };
}
