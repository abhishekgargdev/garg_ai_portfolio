'use client';

import { useState } from 'react';
import { Ban, Download, ShieldAlert, Trash2 } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { formatShortDate } from '@/lib/utils';
import { useApi } from '@/hooks';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Select,
  TableSkeleton,
  useToast,
} from '@/components/ui';
import type { ChatbotBlockedVisitorItem } from '@/types/chatbot';

export function ChatPrivacyTools() {
  const { toast } = useToast();
  const [purgeDays, setPurgeDays] = useState('90');
  const [visitorIdInput, setVisitorIdInput] = useState('');
  const [blockType, setBlockType] = useState<'visitorId' | 'ipHash'>('visitorId');
  const [blockValue, setBlockValue] = useState('');
  const [blockReason, setBlockReason] = useState('');

  const [busyAction, setBusyAction] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'purge' | 'delete_visitor' | null>(null);
  const [unblockId, setUnblockId] = useState<string | null>(null);

  const {
    data: blockedData,
    error: blockedError,
    isLoading: blockedLoading,
    mutate: mutateBlocked,
  } = useApi<{ items: ChatbotBlockedVisitorItem[] }>(API_ROUTES.ADMIN_CHATS_BLOCKED);

  const runPurge = async () => {
    setBusyAction(true);
    try {
      const days = Math.max(1, Number(purgeDays) || 90);
      const res = await apiClient.post<{ deletedConversations: number; deletedMessages: number }>(
        API_ROUTES.ADMIN_CHATS_PRIVACY,
        { action: 'purge_older_than', days },
      );
      toast({
        title: `Purged ${res.data.deletedConversations} conversation(s)`,
        description: `${res.data.deletedMessages} messages removed.`,
        variant: 'success',
      });
      setConfirmAction(null);
    } catch (err) {
      toast({
        title: 'Purge failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const runDeleteVisitor = async () => {
    const clean = visitorIdInput.trim();
    if (clean.length < 4) return;
    setBusyAction(true);
    try {
      const res = await apiClient.post<{ deletedConversations: number; deletedMessages: number }>(
        API_ROUTES.ADMIN_CHATS_PRIVACY,
        { action: 'delete_visitor', visitorId: clean },
      );
      toast({
        title: `Deleted ${res.data.deletedConversations} conversation(s)`,
        description: `${res.data.deletedMessages} messages removed for visitor.`,
        variant: 'success',
      });
      setConfirmAction(null);
    } catch (err) {
      toast({
        title: 'Delete visitor failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const runExportVisitor = async () => {
    const clean = visitorIdInput.trim();
    if (clean.length < 4) {
      toast({ title: 'Enter a visitor ID first.', variant: 'error' });
      return;
    }
    setBusyAction(true);
    try {
      const res = await apiClient.post<Record<string, unknown>>(API_ROUTES.ADMIN_CHATS_PRIVACY, {
        action: 'export_visitor',
        visitorId: clean,
      });
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `visitor-export-${clean.slice(0, 20)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Visitor data exported', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddBlock = async () => {
    if (blockValue.trim().length < 4) {
      toast({ title: 'Enter a visitor ID or IP hash to block.', variant: 'error' });
      return;
    }
    setBusyAction(true);
    try {
      await apiClient.post(API_ROUTES.ADMIN_CHATS_BLOCKED, {
        type: blockType,
        value: blockValue.trim(),
        reason: blockReason.trim(),
      });
      setBlockValue('');
      setBlockReason('');
      toast({ title: 'Visitor blocked', variant: 'success' });
      await mutateBlocked();
    } catch (err) {
      toast({
        title: 'Unable to block visitor',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnblock = async () => {
    if (!unblockId) return;
    setBusyAction(true);
    try {
      await apiClient.delete(`${API_ROUTES.ADMIN_CHATS_BLOCKED}?id=${encodeURIComponent(unblockId)}`);
      toast({ title: 'Visitor unblocked', variant: 'success' });
      setUnblockId(null);
      await mutateBlocked();
    } catch (err) {
      toast({
        title: 'Unblock failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const blockedItems = blockedData?.items ?? [];

  return (
    <div className="space-y-5">
      {/* Data Retention & Visitor GDPR Tools */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-[var(--accent-solid)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Privacy &amp; Retention Tools
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Manual retention purges and visitor data subject export / erasure requests (all audit-logged).
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4">
            <FormField label="Purge chats older than (days)">
              <Input
                type="number"
                min={1}
                max={3650}
                value={purgeDays}
                onChange={(e) => setPurgeDays(e.target.value)}
                disabled={busyAction}
              />
            </FormField>
            <Button
              size="sm"
              variant="danger"
              disabled={busyAction}
              onClick={() => setConfirmAction('purge')}
              leftIcon={<Trash2 className="h-4 w-4" />}
            >
              Delete older chats now
            </Button>
          </div>

          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4">
            <FormField label="Visitor ID (for export or erasure)">
              <Input
                value={visitorIdInput}
                onChange={(e) => setVisitorIdInput(e.target.value)}
                placeholder="vis_..."
                disabled={busyAction}
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busyAction || visitorIdInput.trim().length < 4}
                onClick={() => void runExportVisitor()}
                leftIcon={<Download className="h-4 w-4" />}
              >
                Export visitor JSON
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={busyAction || visitorIdInput.trim().length < 4}
                onClick={() => setConfirmAction('delete_visitor')}
                leftIcon={<Trash2 className="h-4 w-4" />}
              >
                Delete visitor chats
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Blocked Visitors Manager */}
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Blocked Visitors &amp; IP Hashes
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Raw IP addresses are never stored or displayed; only salted SHA-256 IP hashes are used.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <Select
            aria-label="Block identifier type"
            value={blockType}
            onChange={(e) => setBlockType(e.target.value as 'visitorId' | 'ipHash')}
            options={[
              { value: 'visitorId', label: 'Visitor ID' },
              { value: 'ipHash', label: 'IP Hash' },
            ]}
          />
          <Input
            value={blockValue}
            onChange={(e) => setBlockValue(e.target.value)}
            placeholder="Visitor ID or IP hash..."
            disabled={busyAction}
          />
          <Input
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Reason (optional)"
            disabled={busyAction}
          />
          <Button
            variant="danger"
            size="sm"
            isLoading={busyAction}
            onClick={() => void handleAddBlock()}
            leftIcon={<Ban className="h-4 w-4" />}
          >
            Block identifier
          </Button>
        </div>

        {blockedLoading ? (
          <TableSkeleton rows={3} />
        ) : blockedError ? (
          <ErrorState
            title="Unable to load blocked list"
            description={blockedError.message}
            onRetry={() => void mutateBlocked()}
          />
        ) : blockedItems.length === 0 ? (
          <EmptyState
            icon={<Ban className="h-5 w-5" />}
            title="No blocked visitors"
            description="Abusive visitor IDs or IP hashes you block from transcripts will appear here."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
            {blockedItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="danger">{item.type}</Badge>
                    <code className="font-mono text-[var(--text-primary)]">
                      {item.value.slice(0, 28)}
                      {item.value.length > 28 ? '…' : ''}
                    </code>
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {item.reason || 'No reason provided'} · Blocked {formatShortDate(item.createdAt)}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setUnblockId(item.id)}
                >
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmAction === 'purge'}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void runPurge()}
        isLoading={busyAction}
        title={`Purge chats older than ${purgeDays} days?`}
        description="This permanently deletes all conversations and messages older than the specified retention window."
        confirmLabel="Purge now"
      />

      <ConfirmDialog
        open={confirmAction === 'delete_visitor'}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void runDeleteVisitor()}
        isLoading={busyAction}
        title="Delete all chats for this visitor?"
        description={`This permanently erases all stored conversations and messages for visitor "${visitorIdInput}".`}
        confirmLabel="Erase visitor data"
      />

      <ConfirmDialog
        open={Boolean(unblockId)}
        onClose={() => setUnblockId(null)}
        onConfirm={() => void handleUnblock()}
        isLoading={busyAction}
        title="Unblock this visitor?"
        description="The visitor will be allowed to open and use the portfolio chatbot again."
        confirmLabel="Unblock"
        variant="primary"
      />
    </div>
  );
}
