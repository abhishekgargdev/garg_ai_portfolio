'use client';

import { useEffect, useState } from 'react';
import {
  Code2,
  Download,
  Eye,
  FileJson,
  FileText,
  History,
  Send,
  Wand2,
} from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY, type PortfolioSectionKey } from '@/constants/sections';
import { apiClient } from '@/lib/http';
import { clearServiceWorkerCaches } from '@/hooks/use-service-worker';
import { formatShortDate } from '@/lib/utils';
import { profileWorkspaceSchema, type ProfileWorkspaceInput } from '@/lib/validators/profile-workspace';
import { profileSectionConfig } from '@/sections/configs/profile.section';
import { useApi } from '@/hooks';
import { Button, ErrorState, FormSkeleton, Tabs, useToast } from '@/components/ui';
import {
  AiSuggestTab,
  JsonEditorTab,
  LivePreviewTab,
  SectionFormGroups,
  VersionHistoryDrawer,
} from '@/components/admin/section-manager';
import { SectionOrderManager } from '@/components/admin/profile/section-order-manager';
import type { VersionSnapshot } from '@/types/section';

interface ProfileWorkspaceApiResponse {
  workspace: ProfileWorkspaceInput;
  version: number;
  versions: VersionSnapshot[];
  updatedAt: string;
  source: 'database' | 'sample';
}

const AUTOSAVE_KEY = 'ag_draft_profile_workspace';

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ProfileAdminView() {
  const { toast } = useToast();
  const { data, error, isLoading, mutate } = useApi<ProfileWorkspaceApiResponse>(
    API_ROUTES.ADMIN_PROFILE,
    { silentError: true },
  );

  const [syncedSignature, setSyncedSignature] = useState<string>('');
  const [activeTab, setActiveTab] = useState('form');
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [rawJson, setRawJson] = useState('{}');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const incomingSig = data ? `${data.version}-${data.updatedAt}` : '';
  if (data && incomingSig !== syncedSignature && !dirty) {
    setSyncedSignature(incomingSig);
    const initial = data.workspace as unknown as Record<string, unknown>;
    setDraft(initial);
    setRawJson(JSON.stringify(initial, null, 2));
  }

  // Warn before leaving page with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Autosave draft every 30s locally
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setInterval(() => {
      try {
        window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(draft));
        setLastAutosavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        );
      } catch {
        // Ignore storage errors
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [dirty, draft]);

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

  const handleSave = async () => {
    const parsed = profileWorkspaceSchema.safeParse(draft);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'fullName');
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      setActiveTab('form');
      toast({
        variant: 'error',
        title: 'Validation errors found',
        description: 'Fix the highlighted fields before publishing.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await apiClient.put<ProfileWorkspaceApiResponse>(
        API_ROUTES.ADMIN_PROFILE,
        parsed.data,
      );
      setDirty(false);
      setSyncedSignature(`${res.data.version}-${res.data.updatedAt}`);
      const nextObj = res.data.workspace as unknown as Record<string, unknown>;
      setDraft(nextObj);
      setRawJson(JSON.stringify(nextObj, null, 2));
      try {
        window.localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        // ignore
      }
      await clearServiceWorkerCaches();
      await mutate({ data: res.data, meta: null }, { revalidate: false });
      toast({
        variant: 'success',
        title: `Profile & layout published (v${res.data.version})`,
        description: 'Public caches invalidated and AuditLog recorded.',
        action: { label: 'View on site', href: PUBLIC_ROUTES.HOME },
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save profile workspace',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (version: number) => {
    const res = await apiClient.post<ProfileWorkspaceApiResponse>(API_ROUTES.ADMIN_PROFILE, {
      action: 'revert',
      version,
    });
    setDirty(false);
    setSyncedSignature(`${res.data.version}-${res.data.updatedAt}`);
    const nextObj = res.data.workspace as unknown as Record<string, unknown>;
    setDraft(nextObj);
    setRawJson(JSON.stringify(nextObj, null, 2));
    await clearServiceWorkerCaches();
    await mutate({ data: res.data, meta: null }, { revalidate: false });
    toast({
      variant: 'success',
      title: `Restored profile snapshot v${version}`,
      action: { label: 'View on site', href: PUBLIC_ROUTES.HOME },
    });
  };

  if (isLoading && !data) {
    return <FormSkeleton fields={8} />;
  }

  if (error) {
    return (
      <ErrorState
        title="Failed to load Profile workspace"
        description={error.message}
        onRetry={() => mutate()}
      />
    );
  }

  const currentOrder = Array.isArray(draft.sectionOrder)
    ? (draft.sectionOrder as PortfolioSectionKey[])
    : [...DEFAULT_SECTION_ORDER];
  const currentVisibility =
    draft.sectionVisibility && typeof draft.sectionVisibility === 'object'
      ? (draft.sectionVisibility as Record<string, boolean>)
      : { ...DEFAULT_SECTION_VISIBILITY };

  return (
    <div className="space-y-6">
      {/* Header & Primary Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {profileSectionConfig.label}
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">
            {profileSectionConfig.description}
          </p>
          {data && (
            <p className="text-xs text-[var(--text-muted)] tabular-numerals">
              Revision v{data.version} · Updated {formatShortDate(data.updatedAt)}
              {dirty ? ' · Unsaved changes' : ''}
              {lastAutosavedAt ? ` · Autosaved ${lastAutosavedAt}` : ''}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              downloadJsonFile('profile-sample.json', profileSectionConfig.sampleJson);
              toast({ variant: 'success', title: 'Sample JSON downloaded' });
            }}
            leftIcon={<FileJson className="h-3.5 w-3.5" />}
          >
            Sample JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              downloadJsonFile('profile-export.json', [draft]);
              toast({ variant: 'success', title: 'Exported current profile JSON' });
            }}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Export
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHistoryOpen(true)}
            leftIcon={<History className="h-3.5 w-3.5" />}
          >
            History ({data?.versions.length ?? 0})
          </Button>
          <Button
            type="button"
            size="sm"
            isLoading={saving}
            onClick={handleSave}
            leftIcon={<Send className="h-3.5 w-3.5" />}
          >
            Save &amp; Publish
          </Button>
        </div>
      </div>

      {/* Scrollable segmented control on mobile */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Tabs
          layoutGroupId="profile-workspace-tabs"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'form', label: 'Form', icon: <FileText className="h-3.5 w-3.5" /> },
            { id: 'json', label: 'JSON', icon: <Code2 className="h-3.5 w-3.5" /> },
            { id: 'ai', label: 'AI Suggest', icon: <Wand2 className="h-3.5 w-3.5" /> },
            { id: 'preview', label: 'Live Preview', icon: <Eye className="h-3.5 w-3.5" /> },
          ]}
        />
      </div>

      {activeTab === 'form' && (
        <div className="space-y-6">
          <SectionFormGroups
            fields={profileSectionConfig.fields}
            draft={draft}
            onChangeField={updateField}
            fieldErrors={fieldErrors}
            sectionKey={profileSectionConfig.key}
            disabled={saving}
          />

          <SectionOrderManager
            order={currentOrder}
            visibility={currentVisibility}
            disabled={saving}
            onChange={({ sectionOrder, sectionVisibility }) => {
              setDirty(true);
              setDraft((prev) => {
                const next = { ...prev, sectionOrder, sectionVisibility };
                setRawJson(JSON.stringify(next, null, 2));
                return next;
              });
            }}
          />
        </div>
      )}

      {activeTab === 'json' && (
        <JsonEditorTab
          config={profileSectionConfig}
          rawJson={rawJson}
          disabled={saving}
          onRawJsonChange={(text) => {
            setRawJson(text);
            setDirty(true);
          }}
          onApplyToForm={(parsed) => {
            setDraft(parsed);
            setRawJson(JSON.stringify(parsed, null, 2));
            setDirty(true);
            setActiveTab('form');
          }}
        />
      )}

      {activeTab === 'ai' && (
        <AiSuggestTab
          sectionKey={profileSectionConfig.key}
          fields={profileSectionConfig.fields}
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

      {activeTab === 'preview' && <LivePreviewTab config={profileSectionConfig} draft={draft} />}

      <VersionHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Profile & Layout"
        currentVersion={data?.version ?? 1}
        versions={data?.versions ?? []}
        onRestore={handleRestore}
      />
    </div>
  );
}
