'use client';

import { useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  FileJson,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  SectionHeader,
  Select,
  Switch,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import {
  BACKUP_COLLECTIONS,
  BACKUP_COLLECTION_LABELS,
  BACKUP_SCHEMA_VERSION,
  type BackupCollectionKey,
} from '@/constants/system';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type { BackupImportPreviewDto, BackupSnapshotRecordDto } from '@/types/system';
import { BackupSkeleton } from './system-skeletons';

interface BackupHistoryResponse {
  history: BackupSnapshotRecordDto[];
  schedule: { weeklyEnabled: boolean; retentionCount: number };
  cloudinaryConfigured: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupWorkspace() {
  const { toast } = useToast();
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const { data, error, isLoading, mutate } = useApi<BackupHistoryResponse>(
    API_ROUTES.ADMIN_BACKUP_HISTORY,
  );

  const [selectedCollections, setSelectedCollections] = useState<BackupCollectionKey[]>([
    ...BACKUP_COLLECTIONS,
  ]);

  const [rawJson, setRawJson] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [previewing, setPreviewing] = useState(false);
  const [previewResult, setPreviewResult] = useState<BackupImportPreviewDto | null>(null);
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);
  const [applyingImport, setApplyingImport] = useState(false);

  const [runningSnapshot, setRunningSnapshot] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [weeklyEnabled, setWeeklyEnabled] = useState<boolean | null>(null);
  const [retentionCount, setRetentionCount] = useState<number | null>(null);

  const [overwriteSeed, setOverwriteSeed] = useState(false);
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  function toggleCollection(key: BackupCollectionKey) {
    setSelectedCollections((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  function buildExportHref(all: boolean): string {
    const params = new URLSearchParams({ download: '1' });
    if (!all && selectedCollections.length > 0 && selectedCollections.length < BACKUP_COLLECTIONS.length) {
      params.set('collections', selectedCollections.join(','));
    }
    return `${API_ROUTES.ADMIN_BACKUP_EXPORT}?${params.toString()}`;
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    setPreviewResult(null);
    toast({ variant: 'info', title: `Loaded ${file.name}`, description: 'Run Dry-Run Preview to validate.' });
  }

  function parseBackupJson(): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast({ variant: 'error', title: 'Invalid JSON', description: 'Backup payload must be a JSON object.' });
        return null;
      }
      return parsed as Record<string, unknown>;
    } catch {
      toast({ variant: 'error', title: 'Malformed JSON', description: 'Check JSON syntax before validating.' });
      return null;
    }
  }

  async function handleDryRun() {
    const parsed = parseBackupJson();
    if (!parsed) return;
    setPreviewing(true);
    try {
      const res = await http.post<BackupImportPreviewDto>(API_ROUTES.ADMIN_BACKUP_IMPORT, {
        dryRun: true,
        mode: importMode,
        backup: parsed,
      });
      if (res.data) {
        setPreviewResult(res.data);
        toast({
          variant: 'success',
          title: 'Dry-run validation passed',
          description: `Validated ${res.data.summary.length} collection(s). Review before applying.`,
        });
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Backup validation failed',
        description: err instanceof Error ? err.message : 'Schema validation rejected payload.',
      });
    } finally {
      setPreviewing(false);
    }
  }

  async function handleApplyImport() {
    const parsed = parseBackupJson();
    if (!parsed) return;
    setApplyingImport(true);
    try {
      const res = await http.post<BackupImportPreviewDto>(API_ROUTES.ADMIN_BACKUP_IMPORT, {
        dryRun: false,
        mode: importMode,
        backup: parsed,
      });
      if (res.data) {
        setPreviewResult(res.data);
      }
      setConfirmApplyOpen(false);
      toast({
        variant: 'success',
        title: 'Backup restored',
        description: `Applied ${importMode} restore across validated collections.`,
      });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Restore failed',
        description: err instanceof Error ? err.message : 'Could not apply backup import.',
      });
    } finally {
      setApplyingImport(false);
    }
  }

  async function handleRunBackupNow() {
    setRunningSnapshot(true);
    try {
      await http.post(API_ROUTES.ADMIN_BACKUP_HISTORY, {});
      toast({
        variant: 'success',
        title: 'Snapshot created',
        description: data?.cloudinaryConfigured
          ? 'Versioned JSON uploaded to Cloudinary raw storage.'
          : 'Snapshot logged in backup history (configure Cloudinary for cloud archival).',
      });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Backup snapshot failed',
        description: err instanceof Error ? err.message : 'Unable to create snapshot.',
      });
    } finally {
      setRunningSnapshot(false);
    }
  }

  async function handleSaveSchedule() {
    setSavingSchedule(true);
    try {
      const nextWeekly = weeklyEnabled ?? data?.schedule.weeklyEnabled ?? true;
      const nextRetention = retentionCount ?? data?.schedule.retentionCount ?? 8;
      await http.put(API_ROUTES.ADMIN_SETTINGS, {
        backupSchedule: {
          weeklyEnabled: nextWeekly,
          retentionCount: nextRetention,
        },
      });
      toast({ variant: 'success', title: 'Backup schedule saved' });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not update schedule',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleSeedSamples() {
    setSeeding(true);
    try {
      const res = await http.post<{ seeded: Record<string, number>; skipped: string[] }>(
        API_ROUTES.ADMIN_BACKUP_SEED,
        { overwriteExisting: overwriteSeed },
      );
      const count = Object.values(res.data?.seeded ?? {}).reduce((a, b) => a + b, 0);
      setConfirmSeedOpen(false);
      toast({
        variant: 'success',
        title: 'Sample data seeded',
        description: `Inserted ${count} document(s). ${
          res.data?.skipped.length ? `Skipped: ${res.data.skipped.length}.` : ''
        }`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Seeding failed',
        description: err instanceof Error ? err.message : 'Could not seed sample fixtures.',
      });
    } finally {
      setSeeding(false);
    }
  }

  if (isLoading && !data) return <BackupSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Backup & Restore"
        description={error?.message ?? 'Check connection and try again.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const effectiveWeekly = weeklyEnabled ?? data.schedule.weeklyEnabled;
  const effectiveRetention = retentionCount ?? data.schedule.retentionCount;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Disaster Recovery"
        title="Backup &amp; Restore"
        subtitle="Export versioned JSON snapshots, validate imports with dry-run previews, schedule weekly Cloudinary raw archives, or seed from sample fixtures."
      />

      <input
        ref={importFileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          void handleFileSelect(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Download className="h-4 w-4 text-[var(--accent-solid)]" /> Versioned JSON Export
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Schema v{BACKUP_SCHEMA_VERSION}. Sensitive credential hashes and OAuth tokens are automatically stripped.
              </p>
            </div>
            <Badge variant="accent">v{BACKUP_SCHEMA_VERSION}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setSelectedCollections([...BACKUP_COLLECTIONS])}
            >
              Select All ({BACKUP_COLLECTIONS.length})
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setSelectedCollections([])}>
              Clear Selection
            </Button>
          </div>

          <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:grid-cols-2">
            {BACKUP_COLLECTIONS.map((col) => {
              const checked = selectedCollections.includes(col);
              return (
                <label
                  key={col}
                  className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCollection(col)}
                    className="h-4 w-4 rounded accent-[var(--accent-solid)]"
                  />
                  <span>{BACKUP_COLLECTION_LABELS[col]}</span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={buildExportHref(true)}
              download
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-accent-gradient px-4 text-sm font-medium text-[#050A14] shadow-[var(--shadow-sm)]"
            >
              <FileJson className="h-4 w-4" /> Full Portfolio Export
            </a>
            <a
              href={buildExportHref(false)}
              download
              aria-disabled={selectedCollections.length === 0}
              className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] ${
                selectedCollections.length === 0 ? 'pointer-events-none opacity-50' : 'hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Download className="h-4 w-4 text-[var(--accent-solid)]" /> Export Selected ({selectedCollections.length})
            </a>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Upload className="h-4 w-4 text-[var(--accent-solid)]" /> Validated JSON Import &amp; Dry-Run
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Upload or paste a backup file. Zod validates structure and runs a safe dry-run diff before writing.
              </p>
            </div>
            <Button size="xs" variant="secondary" onClick={() => importFileRef.current?.click()}>
              Choose .json File
            </Button>
          </div>

          <Textarea
            rows={6}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setPreviewResult(null);
            }}
            placeholder='{"schemaVersion": "1.0.0", "collections": { ... }}'
            className="font-mono text-xs"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-48">
              <Select
                aria-label="Restore mode"
                value={importMode}
                onChange={(e) => {
                  setImportMode(e.target.value as 'merge' | 'replace');
                  setPreviewResult(null);
                }}
                options={[
                  { label: 'Merge (upsert safely)', value: 'merge' },
                  { label: 'Replace (overwrite collections)', value: 'replace' },
                ]}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                isLoading={previewing}
                disabled={!rawJson.trim()}
                onClick={handleDryRun}
              >
                <CheckCircle2 className="h-4 w-4" /> Dry-Run Preview
              </Button>
              <Button
                variant={importMode === 'replace' ? 'danger' : 'primary'}
                disabled={!previewResult?.valid}
                onClick={() => setConfirmApplyOpen(true)}
              >
                Apply Restore
              </Button>
            </div>
          </div>

          {previewResult && (
            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">
                  {previewResult.dryRun ? 'Dry-Run Plan' : 'Applied Result'} ({previewResult.mode})
                </span>
                <Badge variant={previewResult.valid ? 'success' : 'danger'}>
                  {previewResult.valid ? 'Valid Schema' : 'Invalid'}
                </Badge>
              </div>
              {previewResult.warnings.map((w, idx) => (
                <p key={idx} className="text-[var(--status-warning)]">
                  • {w}
                </p>
              ))}
              <div className="max-h-40 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                      <th className="py-1">Collection</th>
                      <th className="py-1">Incoming</th>
                      <th className="py-1">Insert</th>
                      <th className="py-1">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular-numerals">
                    {previewResult.summary.map((row) => (
                      <tr key={row.collection}>
                        <td className="py-1 font-mono text-[var(--text-primary)]">{row.collection}</td>
                        <td className="py-1">{row.incomingCount}</td>
                        <td className="py-1 text-[var(--status-success)]">+{row.wouldInsert}</td>
                        <td className="py-1 text-[var(--accent-solid)]">~{row.wouldUpdate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="space-y-4">
          <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <CloudUpload className="h-4 w-4 text-[var(--accent-solid)]" /> Scheduled Weekly Backup
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Runs every Sunday via <code className="font-mono">/api/cron/backup-weekly</code> and archives a versioned JSON snapshot to Cloudinary raw storage.
          </p>
          <Switch
            checked={effectiveWeekly}
            onChange={(v) => setWeeklyEnabled(v)}
            label="Enable weekly Cloudinary raw backup"
          />
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Retention Snapshots (1–52)
            </label>
            <Input
              type="number"
              min={1}
              max={52}
              value={effectiveRetention}
              onChange={(e) => setRetentionCount(Number(e.target.value) || 8)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" isLoading={savingSchedule} onClick={handleSaveSchedule}>
              Save Schedule
            </Button>
            <Button size="sm" isLoading={runningSnapshot} onClick={handleRunBackupNow}>
              <RefreshCw className="h-3.5 w-3.5" /> Run Backup Now
            </Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-solid)]" /> Seed from Samples
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Populates empty portfolio collections from verified JSON fixtures in <code className="font-mono">src/data/samples</code>. Safe by default (skips populated collections).
          </p>
          <Switch
            checked={overwriteSeed}
            onChange={setOverwriteSeed}
            label="Overwrite existing collection records"
            description="Off by default — only empty collections are populated."
          />
          <Button
            variant={overwriteSeed ? 'danger' : 'secondary'}
            onClick={() => setConfirmSeedOpen(true)}
          >
            <Database className="h-4 w-4" /> Seed from Samples
          </Button>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Snapshot History</h3>
            <Badge variant={data.cloudinaryConfigured ? 'success' : 'neutral'}>
              {data.cloudinaryConfigured ? 'Cloudinary Ready' : 'Local Preview'}
            </Badge>
          </div>
          {data.history.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No cloud snapshots yet"
              description="Click 'Run Backup Now' to archive your first versioned snapshot."
            />
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {data.history.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant={snap.trigger === 'cron' ? 'accent' : 'neutral'}>
                        {snap.trigger}
                      </Badge>
                      <span className="font-medium text-[var(--text-primary)] tabular-numerals">
                        {snap.totalDocuments} docs · {formatBytes(snap.bytes)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">
                      {new Date(snap.createdAt).toLocaleString()} · {snap.createdBy}
                    </p>
                  </div>
                  {snap.cloudinaryUrl && (
                    <a
                      href={snap.cloudinaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open raw backup in Cloudinary"
                      className="shrink-0 text-[var(--accent-solid)] hover:underline p-1.5"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmApplyOpen}
        onClose={() => setConfirmApplyOpen(false)}
        onConfirm={handleApplyImport}
        title={importMode === 'replace' ? 'Replace collections with backup?' : 'Merge backup into database?'}
        description={
          importMode === 'replace'
            ? 'Replace mode deletes existing documents in the selected collections before inserting backup records. This cannot be undone.'
            : 'Merge mode upserts incoming records by ID or slug while preserving unrelated records.'
        }
        confirmLabel={importMode === 'replace' ? 'Replace Data' : 'Apply Merge'}
        isDanger={importMode === 'replace'}
        isLoading={applyingImport}
      />

      <ConfirmDialog
        open={confirmSeedOpen}
        onClose={() => setConfirmSeedOpen(false)}
        onConfirm={handleSeedSamples}
        title="Seed collections from sample fixtures?"
        description={
          overwriteSeed
            ? 'Overwrite mode is enabled: existing records in seeded collections will be replaced with sample JSON data.'
            : 'Only currently empty collections will be populated from src/data/samples.'
        }
        confirmLabel="Seed Now"
        isDanger={overwriteSeed}
        isLoading={seeding}
      />
    </div>
  );
}
