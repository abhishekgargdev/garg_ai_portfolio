'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Eye,
  FileText,
  Mail,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { REPLY_TEMPLATE_VARIABLES } from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  FormSkeleton,
  Input,
  Modal,
  Select,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { interpolateReplyVariables } from '@/lib/emails/variables';
import { http } from '@/lib/http';
import { cn, slugify } from '@/lib/utils';
import type { EmailTemplateCategory } from '@/lib/validators/emails';
import type {
  EmailTemplateDto,
  EmailTemplatePreviewResult,
} from '@/services/email-template.service';
import type { ReplyTemplateRecord } from '@/types/queries';

type StudioTab = 'ejs' | 'replies';
type EditorPane = 'split' | 'code' | 'preview';
type PreviewMode = 'html' | 'text';
type PreviewDevice = 'desktop' | 'mobile';

const CATEGORY_LABELS: Record<EmailTemplateCategory, string> = {
  contact: 'Contact & Queries',
  security: 'Security & Alerts',
  automation: 'Digests & Automation',
  custom: 'Custom',
};

const NEW_TEMPLATE_STARTER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { margin: 0; padding: 24px 16px; background: #050A14; color: #E2E8F0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    .card { max-width: 600px; margin: 0 auto; background: #0B1221; border: 1px solid #1E293B; border-top: 4px solid #14B8A6; border-radius: 14px; padding: 28px; }
    h1 { font-size: 20px; color: #F8FAFC; margin: 0 0 12px; }
    p { font-size: 15px; line-height: 1.65; color: #CBD5E1; margin: 0 0 14px; }
    .cta { display: inline-block; padding: 11px 20px; border-radius: 10px; background: linear-gradient(135deg, #14B8A6, #0EA5E9); color: #050A14 !important; font-weight: 600; text-decoration: none; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Hello <%= name %>,</h1>
    <p><%= message %></p>
    <% if (typeof ctaUrl !== 'undefined' && ctaUrl) { %>
      <p><a class="cta" href="<%= ctaUrl %>"><%= ctaLabel || 'View Portfolio' %></a></p>
    <% } %>
    <p style="font-size: 13px; color: #94A3B8; margin-top: 24px;">Sent via <%= siteUrl %></p>
  </div>
</body>
</html>`;

const NEW_TEMPLATE_STARTER_TEXT = `Hello <%- name %>,\n\n<%- message %>\n\nSent via <%- siteUrl %>`;

const NEW_TEMPLATE_STARTER_SAMPLE = JSON.stringify(
  {
    name: 'Abhishek Garg',
    message: 'Thank you for connecting. Here is the follow-up overview we discussed.',
    ctaUrl: 'https://abhishekgarg.dev/projects',
    ctaLabel: 'Explore Case Studies',
  },
  null,
  2,
);

export function EmailsStudioWorkspace() {
  const toast = useToast();
  const [studioTab, setStudioTab] = useState<StudioTab>('ejs');

  // --- Tab 1: EJS System & Custom Templates ---
  const ejsApi = useApi<EmailTemplateDto[]>(API_ROUTES.ADMIN_EMAIL_TEMPLATES);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EmailTemplateCategory>('all');
  const [selectedKey, setSelectedKey] = useState<string>('contact-ack');

  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<EmailTemplateCategory>('contact');
  const [subjectTemplate, setSubjectTemplate] = useState('');
  const [htmlTemplate, setHtmlTemplate] = useState('');
  const [textTemplate, setTextTemplate] = useState('');
  const [sampleDataJson, setSampleDataJson] = useState('{}');
  const [dirty, setDirty] = useState(false);

  const [editorPane, setEditorPane] = useState<EditorPane>('split');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('html');
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  const [previewResult, setPreviewResult] = useState<EmailTemplatePreviewResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Add New EJS Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newCategory, setNewCategory] = useState<EmailTemplateCategory>('custom');
  const [newDescription, setNewDescription] = useState('');
  const [newSubject, setNewSubject] = useState('Hello <%= name %> — Update from Abhishek Garg');
  const [creating, setCreating] = useState(false);

  // --- Tab 2: Quick Reply Templates ---
  const repliesApi = useApi<ReplyTemplateRecord[]>(API_ROUTES.ADMIN_QUERY_TEMPLATES);
  const [replySearch, setReplySearch] = useState('');
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [replyName, setReplyName] = useState('');
  const [replyCategory, setReplyCategory] = useState('General');
  const [replySubject, setReplySubject] = useState('Re: {{subject}}');
  const [replyBody, setReplyBody] = useState('');
  const [replySaving, setReplySaving] = useState(false);
  const [deleteReplyTarget, setDeleteReplyTarget] = useState<ReplyTemplateRecord | null>(null);
  const [replyDeleting, setReplyDeleting] = useState(false);
  const [sampleName, setSampleName] = useState('Priya Sharma');
  const [sampleSubject, setSampleSubject] = useState('AI Engineering Consultation');
  const [sampleEmail, setSampleEmail] = useState('priya@example.com');

  const templates = useMemo(() => ejsApi.data ?? [], [ejsApi.data]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.key} ${item.label} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, search, templates]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.key === selectedKey) ?? templates[0] ?? null,
    [selectedKey, templates],
  );

  const runPreview = useCallback(
    async (payload: {
      subjectTemplate: string;
      htmlTemplate: string;
      textTemplate: string;
      sampleDataJson: string;
    }) => {
      setPreviewing(true);
      try {
        const res = await http.post<EmailTemplatePreviewResult>(
          API_ROUTES.ADMIN_EMAIL_TEMPLATE_PREVIEW,
          payload,
        );
        setPreviewResult(res.data);
      } catch (err) {
        setPreviewResult({
          subject: payload.subjectTemplate,
          html: '',
          text: '',
          renderError: err instanceof Error ? err.message : 'Preview request failed.',
        });
      } finally {
        setPreviewing(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!activeTemplate) return;
    setSelectedKey(activeTemplate.key);
    setLabel(activeTemplate.label);
    setDescription(activeTemplate.description);
    setCategory(activeTemplate.category);
    setSubjectTemplate(activeTemplate.subjectTemplate);
    setHtmlTemplate(activeTemplate.htmlTemplate);
    setTextTemplate(activeTemplate.textTemplate);
    setSampleDataJson(activeTemplate.sampleDataJson);
    setDirty(false);
    void runPreview({
      subjectTemplate: activeTemplate.subjectTemplate,
      htmlTemplate: activeTemplate.htmlTemplate,
      textTemplate: activeTemplate.textTemplate,
      sampleDataJson: activeTemplate.sampleDataJson,
    });
  }, [activeTemplate, runPreview]);

  const handleSaveTemplate = async () => {
    if (!activeTemplate) return;
    if (!label.trim() || !subjectTemplate.trim() || !htmlTemplate.trim()) {
      toast.error('Label, subject template, and HTML template are required.');
      return;
    }
    try {
      if (sampleDataJson.trim()) JSON.parse(sampleDataJson);
    } catch (err) {
      toast.error(
        'Invalid Sample Data JSON',
        err instanceof Error ? err.message : 'Check JSON formatting.',
      );
      return;
    }

    setSaving(true);
    try {
      await http.put<EmailTemplateDto>(API_ROUTES.ADMIN_EMAIL_TEMPLATE_ITEM(activeTemplate.key), {
        label: label.trim(),
        description: description.trim(),
        category,
        subjectTemplate: subjectTemplate.trim(),
        htmlTemplate,
        textTemplate,
        sampleDataJson,
      });
      setDirty(false);
      toast.success(`Saved template "${label.trim()}"`);
      await ejsApi.mutate();
      await runPreview({
        subjectTemplate: subjectTemplate.trim(),
        htmlTemplate,
        textTemplate,
        sampleDataJson,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleResetOrDelete = async () => {
    if (!activeTemplate) return;
    setSaving(true);
    try {
      await http.delete(API_ROUTES.ADMIN_EMAIL_TEMPLATE_ITEM(activeTemplate.key));
      toast.success(
        activeTemplate.isSystem
          ? `Restored "${activeTemplate.key}" to bundled default`
          : `Deleted custom template "${activeTemplate.key}"`,
      );
      setResetConfirmOpen(false);
      await ejsApi.mutate();
      if (!activeTemplate.isSystem) {
        setSelectedKey('contact-ack');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete action');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTemplate = async () => {
    const resolvedKey = slugify(newKey || newLabel);
    if (!resolvedKey || resolvedKey.length < 3 || !newLabel.trim()) {
      toast.error('Provide a template name and valid slug key (3+ chars).');
      return;
    }
    setCreating(true);
    try {
      const created = await http.post<EmailTemplateDto>(API_ROUTES.ADMIN_EMAIL_TEMPLATES, {
        key: resolvedKey,
        label: newLabel.trim(),
        description: newDescription.trim(),
        category: newCategory,
        subjectTemplate: newSubject.trim() || 'Message from Abhishek Garg',
        htmlTemplate: NEW_TEMPLATE_STARTER_HTML,
        textTemplate: NEW_TEMPLATE_STARTER_TEXT,
        sampleDataJson: NEW_TEMPLATE_STARTER_SAMPLE,
      });
      toast.success(`Created template "${created.data.label}"`);
      setCreateOpen(false);
      setNewLabel('');
      setNewKey('');
      setNewDescription('');
      await ejsApi.mutate();
      setSelectedKey(created.data.key);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create template');
    } finally {
      setCreating(false);
    }
  };

  // --- Quick Reply Helpers ---
  const resetReplyForm = () => {
    setEditingReplyId(null);
    setReplyName('');
    setReplyCategory('General');
    setReplySubject('Re: {{subject}}');
    setReplyBody('');
  };

  const startEditReply = (tpl: ReplyTemplateRecord) => {
    setEditingReplyId(tpl.id);
    setReplyName(tpl.name);
    setReplyCategory(tpl.category);
    setReplySubject(tpl.subject);
    setReplyBody(tpl.body);
  };

  const handleSaveReply = async () => {
    if (!replyName.trim() || !replySubject.trim() || !replyBody.trim()) {
      toast.error('Template name, subject, and body are required.');
      return;
    }
    setReplySaving(true);
    try {
      if (editingReplyId) {
        await http.patch(API_ROUTES.ADMIN_QUERY_TEMPLATE_ITEM(editingReplyId), {
          name: replyName.trim(),
          category: replyCategory.trim() || 'General',
          subject: replySubject.trim(),
          body: replyBody.trim(),
        });
        toast.success('Quick reply template updated');
      } else {
        await http.post(API_ROUTES.ADMIN_QUERY_TEMPLATES, {
          name: replyName.trim(),
          category: replyCategory.trim() || 'General',
          subject: replySubject.trim(),
          body: replyBody.trim(),
        });
        toast.success('Quick reply template created');
      }
      resetReplyForm();
      await repliesApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save quick reply template');
    } finally {
      setReplySaving(false);
    }
  };

  const handleDeleteReply = async () => {
    if (!deleteReplyTarget) return;
    setReplyDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_QUERY_TEMPLATE_ITEM(deleteReplyTarget.id));
      toast.success('Quick reply template deleted');
      if (editingReplyId === deleteReplyTarget.id) resetReplyForm();
      setDeleteReplyTarget(null);
      await repliesApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete template');
    } finally {
      setReplyDeleting(false);
    }
  };

  const replies = repliesApi.data ?? [];
  const filteredReplies = replies.filter((tpl) => {
    if (!replySearch.trim()) return true;
    const q = replySearch.trim().toLowerCase();
    return `${tpl.name} ${tpl.category} ${tpl.subject} ${tpl.body}`.toLowerCase().includes(q);
  });

  const renderedReplySubject = interpolateReplyVariables(replySubject || 'Re: {{subject}}', {
    name: sampleName,
    subject: sampleSubject,
    email: sampleEmail,
  });
  const renderedReplyBody = interpolateReplyVariables(
    replyBody || 'Hi {{name}},\n\nThanks for reaching out regarding {{subject}}.',
    { name: sampleName, subject: sampleSubject, email: sampleEmail },
  );

  if (ejsApi.isLoading && !ejsApi.data) {
    return <FormSkeleton rows={7} />;
  }

  if (ejsApi.error && !ejsApi.data) {
    return (
      <ErrorState
        title="Unable to load Email Templates"
        description={ejsApi.error.message}
        onRetry={() => void ejsApi.mutate()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] accent-gradient-bg text-[#050a14]">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Email Templates Studio
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              View, add, edit, and live-preview system EJS templates and quick query reply snippets.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {studioTab === 'ejs' && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add EJS Template
            </Button>
          )}
        </div>
      </div>

      <Tabs
        layoutGroupId="email-studio-tabs"
        activeTab={studioTab}
        onChange={(id) => setStudioTab(id as StudioTab)}
        tabs={[
          {
            id: 'ejs',
            label: 'System & Custom EJS Templates',
            icon: <Code2 className="h-3.5 w-3.5" />,
            badge: templates.length,
          },
          {
            id: 'replies',
            label: 'Quick Reply Snippets',
            icon: <Sparkles className="h-3.5 w-3.5" />,
            badge: replies.length,
          },
        ]}
      />

      {studioTab === 'ejs' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Template Catalog */}
          <Card className="space-y-3 lg:col-span-4">
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search templates..."
                  className="pl-8"
                />
              </div>
              <Select
                aria-label="Filter template category"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | EmailTemplateCategory)
                }
                options={[
                  { label: 'All categories', value: 'all' },
                  { label: 'Contact & Queries', value: 'contact' },
                  { label: 'Security & Alerts', value: 'security' },
                  { label: 'Digests & Automation', value: 'automation' },
                  { label: 'Custom Templates', value: 'custom' },
                ]}
              />
            </div>

            <div className="admin-sidebar-scroll max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
              {filteredTemplates.length === 0 ? (
                <EmptyState
                  icon={<Mail className="h-4 w-4" />}
                  title="No matching templates"
                  description="Adjust search filters or create a new custom EJS template."
                />
              ) : (
                filteredTemplates.map((item) => {
                  const selected = item.key === activeTemplate?.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedKey(item.key)}
                      className={cn(
                        'w-full rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer',
                        selected
                          ? 'border-[var(--accent-teal)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </span>
                        <Badge
                          variant={
                            !item.isSystem ? 'accent' : item.customized ? 'warning' : 'neutral'
                          }
                        >
                          {!item.isSystem ? 'Custom' : item.customized ? 'Edited' : 'Bundled'}
                        </Badge>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[var(--accent-teal)]">
                        {item.key}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                        {item.description}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Right Editor & Live Preview */}
          <div className="space-y-4 lg:col-span-8">
            {activeTemplate && (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {activeTemplate.label}
                      </h2>
                      <code className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--accent-teal)]">
                        {activeTemplate.key}
                      </code>
                      <Badge variant="neutral">{CATEGORY_LABELS[activeTemplate.category]}</Badge>
                      {dirty && <Badge variant="warning">Unsaved edits</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {htmlTemplate.length.toLocaleString()} bytes HTML ·{' '}
                      {textTemplate.length.toLocaleString()} bytes plain-text
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
                      {(
                        [
                          { id: 'split', label: 'Split' },
                          { id: 'code', label: 'Edit' },
                          { id: 'preview', label: 'Preview' },
                        ] as const
                      ).map((pane) => (
                        <button
                          key={pane.id}
                          type="button"
                          onClick={() => setEditorPane(pane.id)}
                          className={cn(
                            'rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                            editorPane === pane.id
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                              : 'text-[var(--text-muted)]',
                          )}
                        >
                          {pane.label}
                        </button>
                      ))}
                    </div>

                    {(activeTemplate.customized || !activeTemplate.isSystem) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => setResetConfirmOpen(true)}
                        leftIcon={
                          activeTemplate.isSystem ? (
                            <RotateCcw className="h-3.5 w-3.5" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                          )
                        }
                      >
                        {activeTemplate.isSystem ? 'Reset Default' : 'Delete'}
                      </Button>
                    )}

                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={saving}
                      onClick={() => void handleSaveTemplate()}
                      leftIcon={<Save className="h-3.5 w-3.5" />}
                    >
                      Save Template
                    </Button>
                  </div>
                </div>

                {/* Metadata Fields */}
                {editorPane !== 'preview' && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <FormField label="Display Name" htmlFor="tpl-label" required>
                      <Input
                        id="tpl-label"
                        value={label}
                        onChange={(e) => {
                          setLabel(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </FormField>

                    <FormField label="Category" htmlFor="tpl-category">
                      <Select
                        id="tpl-category"
                        value={category}
                        onChange={(e) => {
                          setCategory(e.target.value as EmailTemplateCategory);
                          setDirty(true);
                        }}
                        options={[
                          { label: 'Contact & Queries', value: 'contact' },
                          { label: 'Security & Alerts', value: 'security' },
                          { label: 'Digests & Automation', value: 'automation' },
                          { label: 'Custom', value: 'custom' },
                        ]}
                      />
                    </FormField>

                    <FormField label="Subject Line (EJS)" htmlFor="tpl-subject" required>
                      <Input
                        id="tpl-subject"
                        value={subjectTemplate}
                        onChange={(e) => {
                          setSubjectTemplate(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </FormField>

                    <div className="sm:col-span-3">
                      <FormField label="Purpose / Description" htmlFor="tpl-desc">
                        <Input
                          id="tpl-desc"
                          value={description}
                          onChange={(e) => {
                            setDescription(e.target.value);
                            setDirty(true);
                          }}
                          placeholder="When this template is sent and what context variables it expects"
                        />
                      </FormField>
                    </div>
                  </div>
                )}

                <div
                  className={cn(
                    'grid gap-4',
                    editorPane === 'split' ? 'xl:grid-cols-2' : 'grid-cols-1',
                  )}
                >
                  {/* Source Editors */}
                  {editorPane !== 'preview' && (
                    <div className="space-y-3">
                      <FormField
                        label="HTML Template (EJS)"
                        htmlFor="tpl-html"
                        hint="Uses <%= value %> for automatic XML/HTML escaping."
                      >
                        <Textarea
                          id="tpl-html"
                          rows={12}
                          value={htmlTemplate}
                          onChange={(e) => {
                            setHtmlTemplate(e.target.value);
                            setDirty(true);
                          }}
                          spellCheck={false}
                          className="font-mono text-xs"
                        />
                      </FormField>

                      <FormField label="Plain-Text Fallback (EJS)" htmlFor="tpl-text">
                        <Textarea
                          id="tpl-text"
                          rows={5}
                          value={textTemplate}
                          onChange={(e) => {
                            setTextTemplate(e.target.value);
                            setDirty(true);
                          }}
                          spellCheck={false}
                          className="font-mono text-xs"
                        />
                      </FormField>

                      <FormField
                        label="Sample Data Context (JSON)"
                        htmlFor="tpl-sample"
                        hint="Used to render live HTML and Plain-Text previews."
                      >
                        <Textarea
                          id="tpl-sample"
                          rows={6}
                          value={sampleDataJson}
                          onChange={(e) => {
                            setSampleDataJson(e.target.value);
                            setDirty(true);
                          }}
                          spellCheck={false}
                          className="font-mono text-xs"
                        />
                      </FormField>
                    </div>
                  )}

                  {/* Live Preview Pane */}
                  {editorPane !== 'code' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setPreviewMode('html')}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                              previewMode === 'html'
                                ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                                : 'text-[var(--text-muted)]',
                            )}
                          >
                            <Eye className="h-3 w-3" /> HTML Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode('text')}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                              previewMode === 'text'
                                ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                                : 'text-[var(--text-muted)]',
                            )}
                          >
                            <FileText className="h-3 w-3" /> Plain Text
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {previewMode === 'html' && (
                            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
                              <button
                                type="button"
                                aria-label="Desktop preview"
                                onClick={() => setPreviewDevice('desktop')}
                                className={cn(
                                  'rounded-[var(--radius-sm)] p-1.5 cursor-pointer',
                                  previewDevice === 'desktop'
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                                    : 'text-[var(--text-muted)]',
                                )}
                              >
                                <Monitor className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Mobile preview"
                                onClick={() => setPreviewDevice('mobile')}
                                className={cn(
                                  'rounded-[var(--radius-sm)] p-1.5 cursor-pointer',
                                  previewDevice === 'mobile'
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                                    : 'text-[var(--text-muted)]',
                                )}
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            isLoading={previewing}
                            onClick={() =>
                              void runPreview({
                                subjectTemplate,
                                htmlTemplate,
                                textTemplate,
                                sampleDataJson,
                              })
                            }
                            leftIcon={<RefreshCw className="h-3 w-3" />}
                          >
                            Refresh Preview
                          </Button>
                        </div>
                      </div>

                      {previewResult?.renderError && (
                        <div className="rounded-[var(--radius-md)] border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                          <strong>EJS / JSON error:</strong> {previewResult.renderError}
                        </div>
                      )}

                      <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                        <span className="font-medium text-[var(--text-muted)]">Subject: </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {previewResult?.subject || subjectTemplate}
                        </span>
                      </div>

                      {previewMode === 'html' ? (
                        <div className="flex justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[#050A14] p-2">
                          <iframe
                            title="Email HTML live preview"
                            sandbox=""
                            srcDoc={previewResult?.html || ''}
                            className={cn(
                              'h-[540px] rounded border border-[var(--border-subtle)] bg-[#050A14] transition-all',
                              previewDevice === 'mobile' ? 'w-[375px]' : 'w-full',
                            )}
                          />
                        </div>
                      ) : (
                        <pre className="admin-sidebar-scroll h-[540px] overflow-auto whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-xs text-[var(--text-secondary)]">
                          {previewResult?.text || 'No plain-text template defined.'}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {studioTab === 'replies' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Quick Reply List */}
          <Card className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Saved Reply Templates ({replies.length})
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={resetReplyForm}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                New Snippet
              </Button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                value={replySearch}
                onChange={(e) => setReplySearch(e.target.value)}
                placeholder="Search reply snippets..."
                className="pl-8"
              />
            </div>

            <div className="admin-sidebar-scroll max-h-[500px] space-y-2 overflow-y-auto pr-1">
              {filteredReplies.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-4 w-4" />}
                  title="No reply templates"
                  description="Create reusable snippets with {{name}}, {{subject}}, and {{email}}."
                />
              ) : (
                filteredReplies.map((tpl) => (
                  <div
                    key={tpl.id}
                    className={cn(
                      'rounded-[var(--radius-md)] border p-3 transition-colors',
                      editingReplyId === tpl.id
                        ? 'border-[var(--accent-teal)] bg-[var(--accent-soft)]/40'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {tpl.name}
                          </span>
                          <Badge variant="neutral">{tpl.category}</Badge>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                          {tpl.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="xs"
                          aria-label={`Edit ${tpl.name}`}
                          onClick={() => startEditReply(tpl)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={() => setDeleteReplyTarget(tpl)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Quick Reply Add/Edit + Live Preview */}
          <Card className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {editingReplyId ? 'Edit Quick Reply Template' : 'Add Quick Reply Template'}
              </h2>
              {editingReplyId && (
                <Button variant="ghost" size="xs" onClick={resetReplyForm}>
                  Switch to Create New
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Template Name" htmlFor="qr-name" required>
                <Input
                  id="qr-name"
                  value={replyName}
                  onChange={(e) => setReplyName(e.target.value)}
                  placeholder="Schedule Discovery Call"
                />
              </FormField>

              <FormField label="Category" htmlFor="qr-cat">
                <Input
                  id="qr-cat"
                  value={replyCategory}
                  onChange={(e) => setReplyCategory(e.target.value)}
                  placeholder="General / Consulting / Hiring"
                />
              </FormField>
            </div>

            <FormField label="Subject Line" htmlFor="qr-subject" required>
              <Input
                id="qr-subject"
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                placeholder="Re: {{subject}}"
              />
            </FormField>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Insert variable:
              </span>
              {REPLY_TEMPLATE_VARIABLES.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => setReplyBody((prev) => `${prev}${prev ? ' ' : ''}${token}`)}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-teal)] hover:border-[var(--border-accent)] cursor-pointer"
                >
                  {token}
                </button>
              ))}
            </div>

            <FormField label="Template Body" htmlFor="qr-body" required>
              <Textarea
                id="qr-body"
                rows={7}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Hi {{name}},&#10;&#10;Thanks for reaching out regarding {{subject}}..."
              />
            </FormField>

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                isLoading={replySaving}
                onClick={() => void handleSaveReply()}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                {editingReplyId ? 'Update Snippet' : 'Create Snippet'}
              </Button>
            </div>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Live Variable Preview
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  aria-label="Sample name"
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  placeholder="Sample {{name}}"
                />
                <Input
                  aria-label="Sample subject"
                  value={sampleSubject}
                  onChange={(e) => setSampleSubject(e.target.value)}
                  placeholder="Sample {{subject}}"
                />
                <Input
                  aria-label="Sample email"
                  value={sampleEmail}
                  onChange={(e) => setSampleEmail(e.target.value)}
                  placeholder="Sample {{email}}"
                />
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                <p className="text-xs">
                  <span className="text-[var(--text-muted)]">Subject: </span>
                  <strong className="text-[var(--text-primary)]">{renderedReplySubject}</strong>
                </p>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                  {renderedReplyBody}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Create New EJS Template Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          if (!creating) setCreateOpen(false);
        }}
        title="Add New EJS Email Template"
        description="Creates a new branded EJS template preloaded with dark-navy HTML + plain-text starter code."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={creating}
              onClick={() => void handleCreateTemplate()}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Template
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label="Template Label" htmlFor="new-tpl-label" required>
            <Input
              id="new-tpl-label"
              value={newLabel}
              onChange={(e) => {
                setNewLabel(e.target.value);
                if (!newKey) setNewKey(slugify(e.target.value));
              }}
              placeholder="Interview Follow-Up"
            />
          </FormField>

          <FormField
            label="Template Key (slug)"
            htmlFor="new-tpl-key"
            hint="Lowercase letters, numbers, and hyphens only."
            required
          >
            <Input
              id="new-tpl-key"
              value={newKey}
              onChange={(e) => setNewKey(slugify(e.target.value))}
              placeholder="interview-follow-up"
              className="font-mono text-xs"
            />
          </FormField>

          <FormField label="Category" htmlFor="new-tpl-cat">
            <Select
              id="new-tpl-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as EmailTemplateCategory)}
              options={[
                { label: 'Custom', value: 'custom' },
                { label: 'Contact & Queries', value: 'contact' },
                { label: 'Security & Alerts', value: 'security' },
                { label: 'Digests & Automation', value: 'automation' },
              ]}
            />
          </FormField>

          <FormField label="Default Subject Line (EJS)" htmlFor="new-tpl-subj">
            <Input
              id="new-tpl-subj"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
            />
          </FormField>

          <FormField label="Description" htmlFor="new-tpl-desc">
            <Textarea
              id="new-tpl-desc"
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="When this template is used..."
            />
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => void handleResetOrDelete()}
        isLoading={saving}
        title={
          activeTemplate?.isSystem ? 'Reset template to bundled default?' : 'Delete custom template?'
        }
        description={
          activeTemplate?.isSystem
            ? `Discard custom edits on "${activeTemplate.key}" and restore the bundled template?`
            : `Permanently remove "${activeTemplate?.key}"?`
        }
        confirmLabel={activeTemplate?.isSystem ? 'Reset to Default' : 'Delete Template'}
        variant="danger"
      />

      <ConfirmDialog
        open={Boolean(deleteReplyTarget)}
        onClose={() => setDeleteReplyTarget(null)}
        onConfirm={() => void handleDeleteReply()}
        isLoading={replyDeleting}
        title="Delete quick reply template?"
        description={
          deleteReplyTarget ? `Delete "${deleteReplyTarget.name}" permanently?` : ''
        }
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
