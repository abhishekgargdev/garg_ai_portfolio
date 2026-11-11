'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageSquarePlus,
  Newspaper,
  PenLine,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  LINKEDIN_CONNECTION_NOTE_MAX_CHARS,
  TARGET_COMPANY_STATUSES,
  type TargetCompanyStatus,
} from '@/constants/linkedin';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import {
  Button,
  ConfirmDialog,
  Drawer,
  FormField,
  Input,
  Select,
  Skeleton,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import type { ContentIdeaRecord, TargetOutreachResult, TargetRecord } from '@/types/linkedin';

export interface TargetDetailDrawerProps {
  targetId: string | null;
  onClose: () => void;
  onEdit: (target: TargetRecord) => void;
  onChanged: () => void;
}

export function TargetDetailDrawer({
  targetId,
  onClose,
  onEdit,
  onChanged,
}: TargetDetailDrawerProps) {
  const router = useRouter();
  const toast = useToast();
  const detailApi = useApi<{ target: TargetRecord; news: ContentIdeaRecord[] }>(
    targetId ? API_ROUTES.ADMIN_TARGET_ITEM(targetId) : null,
  );

  const [refreshingNews, setRefreshingNews] = useState(false);
  const [generatingOutreach, setGeneratingOutreach] = useState(false);
  const [generatingPostIdea, setGeneratingPostIdea] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [selectedContactId, setSelectedContactId] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [outreachAngle, setOutreachAngle] = useState('');
  const [outreach, setOutreach] = useState<TargetOutreachResult | null>(null);
  const [copiedField, setCopiedField] = useState<'note' | 'followup' | null>(null);

  const target = detailApi.data?.target ?? null;
  const news = detailApi.data?.news ?? [];

  const handleStatusChange = async (nextStatus: TargetCompanyStatus) => {
    if (!target) return;
    try {
      await http.patch(API_ROUTES.ADMIN_TARGET_ITEM(target.id), { status: nextStatus });
      toast.success(`Moved ${target.company} to ${nextStatus}`);
      await detailApi.mutate();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleRefreshNews = async () => {
    if (!target) return;
    setRefreshingNews(true);
    try {
      const res = await http.post<{
        target: TargetRecord;
        news: ContentIdeaRecord[];
        inserted: number;
      }>(API_ROUTES.ADMIN_TARGET_NEWS(target.id));
      await detailApi.mutate({ target: res.data.target, news: res.data.news }, false);
      toast.success(`Fetched company news (${res.data.inserted} new item(s))`);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'News refresh failed');
    } finally {
      setRefreshingNews(false);
    }
  };

  const handleGenerateOutreach = async () => {
    if (!target) return;
    const contact = target.contacts.find((c) => c.id === selectedContactId);
    setGeneratingOutreach(true);
    try {
      const res = await http.post<TargetOutreachResult>(
        API_ROUTES.ADMIN_TARGET_OUTREACH(target.id),
        {
          contactName: contact?.name ?? '',
          contactRole: contact?.role ?? '',
          targetRole: targetRole || target.rolesOfInterest[0] || '',
          angle: outreachAngle,
        },
      );
      setOutreach(res.data);
      toast.success('Generated <300-char LinkedIn connection note & follow-up');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Outreach generation failed');
    } finally {
      setGeneratingOutreach(false);
    }
  };

  const handleGeneratePostIdea = async () => {
    if (!target) return;
    setGeneratingPostIdea(true);
    try {
      const res = await http.post<{ idea: ContentIdeaRecord; target: TargetRecord }>(
        API_ROUTES.ADMIN_TARGET_POST_IDEA(target.id),
      );
      toast.success('Created value-first company post idea — opening LinkedIn Studio');
      onClose();
      router.push(
        `${ADMIN_ROUTES.LINKEDIN}?targetId=${encodeURIComponent(target.id)}&ideaId=${encodeURIComponent(res.data.idea.id)}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate company post idea');
    } finally {
      setGeneratingPostIdea(false);
    }
  };

  const handleCopyText = async (field: 'note' | 'followup', text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success(field === 'note' ? 'Connection note copied' : 'Follow-up message copied');
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const handleDelete = async () => {
    if (!target) return;
    setDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_TARGET_ITEM(target.id));
      toast.info(`Removed ${target.company}`);
      setConfirmDeleteOpen(false);
      onClose();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete target');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Drawer
        open={Boolean(targetId)}
        onClose={onClose}
        title={target?.company || 'Company Details'}
        description={
          target
            ? `Priority: ${target.priority.toUpperCase()} · Status: ${target.status}`
            : 'Loading target details...'
        }
        size="lg"
        footer={
          target && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDeleteOpen(true)}
                leftIcon={<Trash2 className="h-4 w-4 text-rose-400" />}
              >
                Delete
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onEdit(target)}
                  leftIcon={<PenLine className="h-4 w-4" />}
                >
                  Edit Company
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={generatingPostIdea}
                  onClick={handleGeneratePostIdea}
                  leftIcon={<Sparkles className="h-4 w-4" />}
                >
                  Generate post idea about this company
                </Button>
              </div>
            </div>
          )
        }
      >
        {detailApi.isLoading || !target ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Quick Links & Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {target.website && (
                  <a
                    href={target.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--accent-teal)] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Website</span>
                  </a>
                )}
                {target.linkedinUrl && (
                  <a
                    href={target.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--accent-sky)] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                )}
                {target.careersUrl && (
                  <a
                    href={target.careersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Careers</span>
                  </a>
                )}
              </div>

              <div className="w-40">
                <Select
                  aria-label="Update company status"
                  value={target.status}
                  onChange={(e) => handleStatusChange(e.target.value as TargetCompanyStatus)}
                >
                  {TARGET_COMPANY_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Roles, Stack, Notes */}
            <div className="space-y-3 text-xs">
              {target.rolesOfInterest.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-[var(--text-primary)]">
                    Roles of Interest
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {target.rolesOfInterest.map((role) => (
                      <span
                        key={role}
                        className="rounded-[var(--radius-sm)] bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent-teal)]"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {target.techStack.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-[var(--text-primary)]">Tech Stack</p>
                  <div className="flex flex-wrap gap-1.5">
                    {target.techStack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-secondary)]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {target.notes && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3 text-[var(--text-secondary)] whitespace-pre-wrap">
                  {target.notes}
                </div>
              )}
            </div>

            {/* Contacts */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent-teal)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Contacts ({target.contacts.length})
                </h3>
              </div>
              {target.contacts.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No contacts tracked yet. Click Edit Company to add hiring managers or engineers.
                </p>
              ) : (
                <div className="space-y-2">
                  {target.contacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{contact.name}</p>
                        {contact.role && (
                          <p className="text-[var(--text-muted)]">{contact.role}</p>
                        )}
                        {contact.note && (
                          <p className="mt-1 text-[var(--text-secondary)]">{contact.note}</p>
                        )}
                      </div>
                      {contact.linkedinUrl && (
                        <a
                          href={contact.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent-teal)] hover:underline"
                        >
                          <span>Profile</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Latest Company News */}
            <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Newspaper className="h-4 w-4 text-[var(--accent-teal)]" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Latest Company News
                  </h3>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={refreshingNews}
                  onClick={handleRefreshNews}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh News
                </Button>
              </div>

              {news.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No news cached yet. Click Refresh News to search hiring, funding, launches, and
                  configured RSS feeds.
                </p>
              ) : (
                <div className="space-y-2">
                  {news.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                    >
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-teal)]"
                      >
                        {item.title}
                      </a>
                      <p className="mt-1 line-clamp-2 text-[var(--text-secondary)]">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {item.sourceLabel} · {new Date(item.publishedAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* AI Outreach Message Generator */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquarePlus className="h-4 w-4 text-[var(--accent-teal)]" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Generate Outreach Message
                  </h3>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={generatingOutreach}
                  onClick={handleGenerateOutreach}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                >
                  Generate Outreach
                </Button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <FormField label="Recipient Contact (optional)" htmlFor="outreach-contact">
                  <Select
                    id="outreach-contact"
                    value={selectedContactId}
                    onChange={(e) => setSelectedContactId(e.target.value)}
                  >
                    <option value="">General engineering contact</option>
                    {target.contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.role ? `(${c.role})` : ''}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Role Focus" htmlFor="outreach-role">
                  <Input
                    id="outreach-role"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder={target.rolesOfInterest[0] || 'Senior AI / Full Stack Engineer'}
                  />
                </FormField>
              </div>

              <FormField label="Optional Angle / Shared Topic" htmlFor="outreach-angle">
                <Input
                  id="outreach-angle"
                  value={outreachAngle}
                  onChange={(e) => setOutreachAngle(e.target.value)}
                  placeholder="e.g., Loved their recent blog post on streaming LLM tool calls"
                />
              </FormField>

              {outreach && (
                <div className="space-y-3 pt-1">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)]/40 bg-[var(--bg-elevated)] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--accent-teal)]">
                        Connection Note ({outreach.connectionNoteChars} /{' '}
                        {LINKEDIN_CONNECTION_NOTE_MAX_CHARS} chars)
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyText('note', outreach.connectionNote)}
                        leftIcon={
                          copiedField === 'note' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        Copy
                      </Button>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
                      {outreach.connectionNote}
                    </p>
                  </div>

                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Follow-Up DM (After Connection Accepted)
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyText('followup', outreach.followUpMessage)}
                        leftIcon={
                          copiedField === 'followup' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        Copy
                      </Button>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                      {outreach.followUpMessage}
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        isLoading={deleting}
        title="Delete target company?"
        description={`Remove "${target?.company ?? ''}" from your target pipeline?`}
        confirmLabel="Delete"
        variant="danger"
      />
    </>
  );
}
