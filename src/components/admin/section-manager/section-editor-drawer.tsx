'use client';

import { useEffect, useState } from 'react';
import { Code2, Eye, FileText, History, Save, Send, Wand2 } from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { clearServiceWorkerCaches } from '@/hooks/use-service-worker';
import { formatShortDate } from '@/lib/utils';
import { Button, ConfirmDialog, Drawer, Switch, Tabs, useToast } from '@/components/ui';
import { SectionFormGroups } from '@/components/admin/section-manager/section-form-groups';
import { JsonEditorTab } from '@/components/admin/section-manager/json-editor-tab';
import { AiSuggestTab } from '@/components/admin/section-manager/ai-suggest-tab';
import { LivePreviewTab } from '@/components/admin/section-manager/live-preview-tab';
import { VersionHistoryDrawer } from '@/components/admin/section-manager/version-history-drawer';
import type { SectionConfig, SectionDocumentBase } from '@/types/section';

export interface SectionEditorDrawerProps {
  open: boolean;
  onClose: () => void;
  config: SectionConfig;
  item: SectionDocumentBase | null;
  onSaved: () => void;
}

function buildInitialDraft(
  config: SectionConfig,
  item: SectionDocumentBase | null,
): Record<string, unknown> {
  if (item) {
    const next: Record<string, unknown> = {
      status: item.status,
      visible: item.visible,
      order: item.order,
    };
    for (const field of config.fields) {
      next[field.name] =
        item[field.name] !== undefined
          ? item[field.name]
          : field.type === 'tags' || field.type === 'repeater'
            ? []
            : field.type === 'switch'
              ? false
              : field.type === 'image-meta'
                ? null
                : '';
    }
    return next;
  }

  const blank: Record<string, unknown> = {
    status: 'draft',
    visible: true,
    order: 0,
  };
  for (const field of config.fields) {
    blank[field.name] =
      field.type === 'tags' || field.type === 'repeater'
        ? []
        : field.type === 'switch'
          ? false
          : field.type === 'image-meta'
            ? null
            : field.type === 'json'
              ? /(technologies|promotions|images|skills|metrics|techStack)$/i.test(field.name)
                ? []
                : null
              : field.type === 'select' || field.type === 'icon'
            ? (field.options?.[0]?.value ?? '')
            : '';
  }
  return blank;
}

export function SectionEditorDrawer({
  open,
  onClose,
  config,
  item,
  onSaved,
}: SectionEditorDrawerProps) {
  const { toast } = useToast();
  const sessionKey = `${open ? 'open' : 'closed'}-${config.key}-${item?._id ?? 'new'}-${item?.version ?? 0}`;
  const autosaveKey = `ag_draft_${config.key}_${item?._id ?? 'new'}`;

  const [trackedKey, setTrackedKey] = useState(sessionKey);
  const [activeTab, setActiveTab] = useState('form');
  const [draft, setDraft] = useState<Record<string, unknown>>(() =>
    buildInitialDraft(config, item),
  );
  const [rawJson, setRawJson] = useState(() =>
    JSON.stringify(buildInitialDraft(config, item), null, 2),
  );
  const [dirty, setDirty] = useState(false);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingMode, setSavingMode] = useState<'draft' | 'published' | null>(null);
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  if (trackedKey !== sessionKey) {
    setTrackedKey(sessionKey);
    if (open) {
      const initial = buildInitialDraft(config, item);
      setDraft(initial);
      setRawJson(JSON.stringify(initial, null, 2));
      setDirty(false);
      setLastAutosavedAt(null);
      setFieldErrors({});
      setActiveTab('form');
    }
  }

  // Unsaved-changes browser navigation guard
  useEffect(() => {
    if (!open || !dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [open, dirty]);

  // Autosave draft locally every 30 seconds while dirty
  useEffect(() => {
    if (!open || !dirty) return;
    const interval = window.setInterval(() => {
      try {
        window.localStorage.setItem(autosaveKey, JSON.stringify(draft));
        setLastAutosavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [open, dirty, autosaveKey, draft]);

  const requestClose = () => {
    if (dirty && !savingMode) {
      setDiscardPromptOpen(true);
      return;
    }
    onClose();
  };

  const updateField = (name: string, value: unknown) => {
    setDirty(true);
    setDraft((prev) => {
      const next = { ...prev, [name]: value };
      setRawJson(JSON.stringify(next, null, 2));
      return next;
    });
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const copy = { ...prev };
      delete copy[name];
      return copy;
    });
  };

  const persist = async (targetStatus: 'draft' | 'published') => {
    let sourceDraft = draft;
    if (activeTab === 'json') {
      try {
        const parsedJson: unknown = JSON.parse(rawJson);
        if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
          toast({ variant: 'error', title: 'JSON must be an object' });
          return;
        }
        sourceDraft = { ...draft, ...(parsedJson as Record<string, unknown>) };
        setDraft(sourceDraft);
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Invalid JSON syntax',
          description: err instanceof Error ? err.message : 'Fix JSON errors before saving.',
        });
        return;
      }
    }

    const payloadToValidate = { ...sourceDraft };
    delete payloadToValidate.status;
    delete payloadToValidate.visible;
    delete payloadToValidate.order;

    const validated = config.zodSchema.safeParse(payloadToValidate);
    if (!validated.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validated.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      if (activeTab !== 'json') {
        setActiveTab('form');
      }
      toast({ variant: 'error', title: 'Please fix highlighted validation errors' });
      return;
    }

    setSavingMode(targetStatus);
    try {
      const body = {
        ...(validated.data as Record<string, unknown>),
        status: targetStatus,
        visible: Boolean(sourceDraft.visible ?? true),
        order: typeof sourceDraft.order === 'number' ? sourceDraft.order : 0,
      };

      if (item) {
        await apiClient.put(API_ROUTES.ADMIN_SECTION_ITEM(config.key, item._id), body);
      } else {
        await apiClient.post(API_ROUTES.ADMIN_SECTION(config.key), body);
      }

      try {
        window.localStorage.removeItem(autosaveKey);
      } catch {
        // ignore
      }

      await clearServiceWorkerCaches();
      setDirty(false);
      toast({
        variant: 'success',
        title: targetStatus === 'published' ? 'Published successfully' : 'Draft saved',
        description: 'Public cache invalidated and AuditLog recorded.',
        action: {
          label: 'View on site',
          href: config.publicPath ?? PUBLIC_ROUTES.HOME,
        },
      });
      onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save record',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const handleRevert = async (versionNum: number) => {
    if (!item) return;
    await apiClient.post(API_ROUTES.ADMIN_SECTION_PUBLISH(config.key, item._id), {
      action: 'revert',
      version: versionNum,
    });
    await clearServiceWorkerCaches();
    toast({ variant: 'success', title: `Reverted to version v${versionNum}` });
    setDirty(false);
    onSaved();
    onClose();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={requestClose}
        widthClassName="max-w-full sm:max-w-3xl"
        title={item ? `Edit ${config.singularLabel}` : `New ${config.singularLabel}`}
        description={
          item
            ? `Version v${item.version} · Updated ${formatShortDate(item.updatedAt)}${
                lastAutosavedAt ? ` · Autosaved ${lastAutosavedAt}` : dirty ? ' · Unsaved changes' : ''
              }`
            : lastAutosavedAt
              ? `Draft autosaved at ${lastAutosavedAt}`
              : config.description
        }
        headerActions={
          item && item.versions.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setHistoryOpen(true)}
              leftIcon={<History className="h-3.5 w-3.5" />}
            >
              <span className="hidden sm:inline">History</span>
            </Button>
          ) : null
        }
        footer={
          <>
            <div className="flex items-center gap-3">
              <Switch
                checked={Boolean(draft.visible ?? true)}
                onChange={(checked) => updateField('visible', checked)}
                label="Visible on site"
                disabled={Boolean(savingMode)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={requestClose} disabled={Boolean(savingMode)}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isLoading={savingMode === 'draft'}
                disabled={savingMode === 'published'}
                onClick={() => persist('draft')}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Draft
              </Button>
              <Button
                size="sm"
                isLoading={savingMode === 'published'}
                disabled={savingMode === 'draft'}
                onClick={() => persist('published')}
                leftIcon={<Send className="h-3.5 w-3.5" />}
              >
                Publish
              </Button>
            </div>
          </>
        }
      >
        <div className="space-y-5">
          {/* Scrollable segmented tabs on mobile */}
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <Tabs
              layoutGroupId="section-editor-tabs"
              activeTab={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'form', label: 'Form', icon: <FileText className="h-3.5 w-3.5" /> },
                { id: 'json', label: 'JSON', icon: <Code2 className="h-3.5 w-3.5" /> },
                { id: 'ai', label: 'AI Suggest', icon: <Wand2 className="h-3.5 w-3.5" /> },
                { id: 'preview', label: 'Preview', icon: <Eye className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>

          {activeTab === 'form' && (
            <SectionFormGroups
              fields={config.fields}
              draft={draft}
              onChangeField={updateField}
              fieldErrors={fieldErrors}
              sectionKey={config.key}
              itemId={item?._id}
              disabled={Boolean(savingMode)}
            />
          )}

          {activeTab === 'json' && (
            <JsonEditorTab
              config={config}
              rawJson={rawJson}
              onRawJsonChange={(text) => {
                setRawJson(text);
                setDirty(true);
                try {
                  const parsed: unknown = JSON.parse(text);
                  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    setDraft((prev) => ({ ...prev, ...(parsed as Record<string, unknown>) }));
                  }
                } catch {
                  // Allow partial/in-progress typing in the JSON editor without breaking rawJson
                }
              }}
              onApplyToForm={(parsed) => {
                setDraft(parsed);
                setRawJson(JSON.stringify(parsed, null, 2));
                setDirty(true);
                setActiveTab('form');
              }}
              disabled={Boolean(savingMode)}
            />
          )}

          {activeTab === 'ai' && (
            <AiSuggestTab
              sectionKey={config.key}
              fields={config.fields}
              currentDraft={draft}
              onAcceptField={(name, value) => updateField(name, value)}
              onAcceptAll={(patch) => {
                const merged = { ...draft, ...patch };
                setDraft(merged);
                setRawJson(JSON.stringify(merged, null, 2));
                setDirty(true);
                setActiveTab('form');
              }}
            />
          )}

          {activeTab === 'preview' && <LivePreviewTab config={config} draft={draft} />}
        </div>
      </Drawer>

      <ConfirmDialog
        open={discardPromptOpen}
        onClose={() => setDiscardPromptOpen(false)}
        title="Discard unsaved changes?"
        description="You have unsaved edits in this drawer. Close anyway and lose your local changes?"
        confirmLabel="Discard"
        onConfirm={() => {
          setDiscardPromptOpen(false);
          setDirty(false);
          onClose();
        }}
      />

      {item && (
        <VersionHistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          title={String(item[config.titleField] ?? config.singularLabel)}
          currentVersion={item.version}
          versions={item.versions}
          onRestore={handleRevert}
        />
      )}
    </>
  );
}
