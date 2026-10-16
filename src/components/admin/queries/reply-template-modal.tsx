'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { REPLY_TEMPLATE_VARIABLES } from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  Textarea,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import type { ReplyTemplateRecord } from '@/types/queries';

export interface ReplyTemplateModalProps {
  open: boolean;
  onClose: () => void;
  templates: ReplyTemplateRecord[];
  onRefresh: () => void;
}

export function ReplyTemplateModal({
  open,
  onClose,
  templates,
  onRefresh,
}: ReplyTemplateModalProps) {
  const toast = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [subject, setSubject] = useState('Re: {{subject}}');
  const [body, setBody] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReplyTemplateRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('General');
    setSubject('Re: {{subject}}');
    setBody('');
  };

  const startEdit = (tpl: ReplyTemplateRecord) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setCategory(tpl.category);
    setSubject(tpl.subject);
    setBody(tpl.body);
  };

  const handleSave = async () => {
    if (!name.trim() || !subject.trim() || !body.trim()) {
      toast.error('Missing fields', 'Template name, subject, and body are required.');
      return;
    }
    setIsSaving(true);
    try {
      if (editingId) {
        await http.patch(API_ROUTES.ADMIN_QUERY_TEMPLATE_ITEM(editingId), {
          name: name.trim(),
          category: category.trim() || 'General',
          subject: subject.trim(),
          body: body.trim(),
        });
        toast.success('Template updated');
      } else {
        await http.post(API_ROUTES.ADMIN_QUERY_TEMPLATES, {
          name: name.trim(),
          category: category.trim() || 'General',
          subject: subject.trim(),
          body: body.trim(),
        });
        toast.success('Template created');
      }
      resetForm();
      onRefresh();
    } catch (err) {
      toast.error(
        'Failed to save template',
        err instanceof Error ? err.message : 'Please check your input.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_QUERY_TEMPLATE_ITEM(deleteTarget.id));
      toast.success('Template deleted');
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      toast.error(
        'Failed to delete template',
        err instanceof Error ? err.message : 'Try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="xl"
        title="Reply Template Manager"
        description="Create and manage reusable reply templates with dynamic {{name}}, {{subject}}, and {{email}} placeholders."
      >
        <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          {/* Saved templates list */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Saved Templates ({templates.length})
              </h3>
              <Button
                variant="ghost"
                size="xs"
                onClick={resetForm}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                New
              </Button>
            </div>

            {templates.length === 0 ? (
              <EmptyState
                icon={<Plus className="h-4 w-4" />}
                title="No templates yet"
                description="Create your first reusable reply template on the right."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-start justify-between gap-3 p-3 hover:bg-[var(--bg-elevated)]/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {tpl.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {tpl.category} · {tpl.subject}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => startEdit(tpl)}
                        aria-label={`Edit ${tpl.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setDeleteTarget(tpl)}
                        aria-label={`Delete ${tpl.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Template form */}
          <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-4">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              {editingId ? 'Edit Template' : 'Create Template'}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Template Name" htmlFor="tpl-name" required>
                <Input
                  id="tpl-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isSaving}
                  placeholder="e.g. Initial Discovery"
                  className="min-h-10 text-xs"
                />
              </FormField>
              <FormField label="Category" htmlFor="tpl-category">
                <Input
                  id="tpl-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={isSaving}
                  placeholder="General / Recruiting / Advisory"
                  className="min-h-10 text-xs"
                />
              </FormField>
            </div>

            <FormField label="Subject Line" htmlFor="tpl-subject" required>
              <Input
                id="tpl-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={isSaving}
                placeholder="Re: {{subject}} — Abhishek Garg"
                className="min-h-10 text-xs"
              />
            </FormField>

            <FormField
              label="Body"
              htmlFor="tpl-body"
              required
              hint="Click a placeholder below to insert it into the template body."
            >
              <Textarea
                id="tpl-body"
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                disabled={isSaving}
                placeholder="Hi {{name}},&#10;&#10;Thank you for reaching out regarding {{subject}}..."
                className="text-xs"
              />
            </FormField>

            <div className="flex flex-wrap items-center gap-1.5">
              {REPLY_TEMPLATE_VARIABLES.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => setBody((prev) => `${prev}${token}`)}
                  className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent-teal)] hover:border-[var(--border-accent)] cursor-pointer"
                >
                  + {token}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {editingId && (
                <Button variant="ghost" size="sm" onClick={resetForm} disabled={isSaving}>
                  Cancel Edit
                </Button>
              )}
              <Button variant="primary" size="sm" isLoading={isSaving} onClick={handleSave}>
                {editingId ? 'Save Changes' : 'Create Template'}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        isLoading={isDeleting}
        title="Delete reply template?"
        description={`Remove "${deleteTarget?.name ?? ''}" permanently from your reply templates.`}
        confirmLabel="Delete Template"
      />
    </>
  );
}
