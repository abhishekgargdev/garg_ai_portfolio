/**
 * Formats an ISO timestamp in the future (or past) as a human-friendly relative expiry string.
 */
export function formatRelativeExpiry(iso: string | null): string {
  if (!iso) return 'No expiry recorded';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Unknown';
  const diffMs = ms - Date.now();
  if (diffMs <= 0) {
    const agoMins = Math.max(1, Math.round(Math.abs(diffMs) / 60_000));
    if (agoMins < 60) return `Expired ${agoMins}m ago`;
    const agoHours = Math.round(agoMins / 60);
    if (agoHours < 48) return `Expired ${agoHours}h ago`;
    return `Expired ${Math.round(agoHours / 24)}d ago`;
  }
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `in ${Math.max(1, mins)}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `in ${hours}h`;
  const days = Math.ceil(diffMs / 86_400_000);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}

/**
 * Formats a past ISO timestamp as a concise relative string (e.g. "5m ago", "2h ago").
 */
export function formatRelativePast(iso: string | null): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Unknown';
  const diffMs = Math.max(0, Date.now() - ms);
  const secs = Math.floor(diffMs / 1000);
  if (secs < 45) return 'Just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString();
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}
