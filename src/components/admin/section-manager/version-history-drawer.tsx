'use client';

import { useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { formatShortDate } from '@/lib/utils';
import { Button, ConfirmDialog, Drawer, EmptyState } from '@/components/ui';
import type { VersionSnapshot } from '@/types/section';

export interface VersionHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  currentVersion: number;
  versions: VersionSnapshot[];
  onRestore: (version: number) => Promise<void>;
}

export function VersionHistoryDrawer({
  open,
  onClose,
  title,
  currentVersion,
  versions,
  onRestore,
}: VersionHistoryDrawerProps) {
  const [confirmVersion, setConfirmVersion] = useState<number | null>(null);
  const [restoring, setRestoring] = useState(false);

  const ordered = [...versions].reverse();

  const handleConfirmRestore = async () => {
    if (confirmVersion === null) return;
    setRestoring(true);
    try {
      await onRestore(confirmVersion);
      setConfirmVersion(null);
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        widthClassName="max-w-xl"
        title={`Version History — ${title}`}
        description={`Current live revision is v${currentVersion}. Restore any previous snapshot cleanly.`}
      >
        {ordered.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No prior snapshots yet"
            description="Every update automatically records a version snapshot so you can roll back safely."
          />
        ) : (
          <div className="space-y-3">
            {ordered.map((snap) => {
              const keys = Object.keys(snap.data ?? {}).filter(
                (k) => !['status', 'visible', 'order'].includes(k),
              );
              return (
                <div
                  key={snap.version}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)] tabular-numerals">
                        Version v{snap.version}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Saved {formatShortDate(snap.savedAt)} · {keys.length} stored field(s)
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmVersion(snap.version)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Restore v{snap.version}
                    </Button>
                  </div>
                  <pre className="mt-3 max-h-40 overflow-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    {JSON.stringify(snap.data, null, 2)}
                  </pre>
                </div>
              );
            })}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmVersion !== null}
        onClose={() => setConfirmVersion(null)}
        isLoading={restoring}
        title={`Restore version v${confirmVersion ?? ''}?`}
        description="Your current content will be saved as a new snapshot before rolling back to the selected version."
        confirmLabel="Restore Snapshot"
        onConfirm={handleConfirmRestore}
      />
    </>
  );
}
