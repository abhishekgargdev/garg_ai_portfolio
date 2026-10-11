'use client';

import { useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, FileUp } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button, ConfirmDialog, Modal, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { ImportMode, ImportResult } from '@/types/section';

export interface SectionImportModalProps {
  open: boolean;
  onClose: () => void;
  sectionKey: string;
  sectionLabel: string;
  onImported: () => void;
}

export function SectionImportModal({
  open,
  onClose,
  sectionKey,
  sectionLabel,
  onImported,
}: SectionImportModalProps) {
  const { toast } = useToast();
  const [rawJson, setRawJson] = useState('');
  const [mode, setMode] = useState<ImportMode>('merge');
  const [checking, setChecking] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [validationResult, setValidationResult] = useState<ImportResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    setValidationResult(null);
    setParseError(null);
  };

  const parseArray = (): Record<string, unknown>[] | null => {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        setParseError(null);
        return parsed as Record<string, unknown>[];
      }
      if (parsed && typeof parsed === 'object') {
        setParseError(null);
        return [parsed as Record<string, unknown>];
      }
      setParseError('JSON must be an array of objects (or a single object).');
      return null;
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON syntax');
      return null;
    }
  };

  const runImport = async (commit: boolean) => {
    const items = parseArray();
    if (!items) return;

    if (commit) setCommitting(true);
    else setChecking(true);

    try {
      const res = await apiClient.post<ImportResult>(
        API_ROUTES.ADMIN_SECTION_IMPORT(sectionKey),
        { items, commit, mode },
      );
      setValidationResult(res.data);

      if (commit && res.data.committed) {
        const created = res.data.createdIds?.length ?? 0;
        const updated = res.data.updatedIds?.length ?? 0;
        toast({
          variant: 'success',
          title: `Imported ${res.data.validCount} item(s)`,
          description:
            mode === 'replace'
              ? `Replaced ${res.data.replacedCount ?? 0} existing record(s).`
              : `${created} created, ${updated} merged by slug/id.`,
        });
        setRawJson('');
        setValidationResult(null);
        setConfirmOpen(false);
        onImported();
        onClose();
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Unable to process import',
      });
    } finally {
      setChecking(false);
      setCommitting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="lg"
        title={`Bulk Import ${sectionLabel}`}
        description="Upload a .json file or paste an array, review validation results, then choose merge or replace."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={checking}
              onClick={() => runImport(false)}
            >
              Validate Rows
            </Button>
            <Button
              size="sm"
              isLoading={committing}
              disabled={!validationResult || validationResult.errorCount > 0}
              onClick={() => setConfirmOpen(true)}
            >
              Commit Import
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]">
              <FileUp className="h-4 w-4" />
              <span>Choose .json file</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
              {(
                [
                  { id: 'merge', label: 'Merge by slug/id' },
                  { id: 'replace', label: 'Replace all' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMode(option.id)}
                  className={cn(
                    'rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    mode === option.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            rows={9}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setValidationResult(null);
            }}
            placeholder='[ { "title": "...", ... } ]'
          />

          {parseError && (
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
              {parseError}
            </p>
          )}

          {validationResult && (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4 text-xs">
              <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                {validationResult.errorCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-[var(--status-danger)]" />
                )}
                <span className="tabular-numerals">
                  {validationResult.validCount} valid row(s) · {validationResult.errorCount} row(s)
                  with errors
                </span>
              </div>

              {validationResult.errors.length > 0 && (
                <ul className="max-h-40 space-y-1.5 overflow-y-auto text-[var(--status-danger)]">
                  {validationResult.errors.map((rowErr) => (
                    <li key={rowErr.row}>
                      Row {rowErr.row}: {rowErr.errors.join('; ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        isLoading={committing}
        title={
          mode === 'replace'
            ? `Replace all ${sectionLabel}?`
            : `Merge ${validationResult?.validCount ?? 0} row(s) into ${sectionLabel}?`
        }
        description={
          mode === 'replace'
            ? `This will permanently delete all existing ${sectionLabel} records and replace them with ${validationResult?.validCount ?? 0} validated row(s).`
            : `Matching records (by _id or slug) will be updated with a new version snapshot; new records will be created.`
        }
        confirmLabel={mode === 'replace' ? 'Replace All' : 'Confirm Merge'}
        onConfirm={() => runImport(true)}
      />
    </>
  );
}
