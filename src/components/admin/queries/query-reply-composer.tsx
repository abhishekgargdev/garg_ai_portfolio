'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CloudUpload,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AI_REPLY_TONES,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENTS_PER_REPLY,
  MAX_DIRECT_ATTACHMENT_BYTES,
  type AiReplyTone,
} from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import { Button, Input, RichTextEditor, Select, useToast } from '@/components/ui';
import { interpolateReplyVariables } from '@/lib/emails/variables';
import { http } from '@/lib/http';
import { formatBytes } from '@/lib/utils';
import type {
  AiDraftReplyResult,
  QueryAttachmentInput,
  QueryRecord,
  QueryReplyResponseData,
  ReplyTemplateRecord,
} from '@/types/queries';

export interface QueryReplyComposerProps {
  query: QueryRecord;
  templates: ReplyTemplateRecord[];
  onReplySent: (result: QueryReplyResponseData) => void;
  onOpenTemplates: () => void;
}

function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function QueryReplyComposer({
  query,
  templates,
  onReplySent,
  onOpenTemplates,
}: QueryReplyComposerProps) {
  const toast = useToast();
  const directFileRef = useRef<HTMLInputElement | null>(null);
  const cloudinaryFileRef = useRef<HTMLInputElement | null>(null);

  const [subject, setSubject] = useState(`Re: ${query.subject}`);
  const [body, setBody] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [ccInput, setCcInput] = useState('');
  const [bccInput, setBccInput] = useState('');
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');
  const [attachments, setAttachments] = useState<QueryAttachmentInput[]>([]);
  const [aiFlags, setAiFlags] = useState<string[]>([]);
  const [aiMeta, setAiMeta] = useState<string | null>(null);
  const [draftingTone, setDraftingTone] = useState<AiReplyTone | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const handleApplyTemplate = (templateId: string) => {
    const tpl = templates.find((item) => item.id === templateId);
    if (!tpl) return;
    const ctx = { name: query.name, subject: query.subject, email: query.email };
    setSubject(interpolateReplyVariables(tpl.subject, ctx));
    setBody(interpolateReplyVariables(tpl.body, ctx));
    toast.info('Template applied', `Interpolated variables for ${query.name}.`);
  };

  const handleAiDraft = async (tone: AiReplyTone) => {
    setDraftingTone(tone);
    try {
      const res = await http.post<AiDraftReplyResult>(
        API_ROUTES.ADMIN_QUERY_AI_DRAFT(query.id),
        { tone },
      );
      setSubject(res.data.subject);
      setBody(res.data.body);
      setAiFlags(res.data.flags);
      setAiMeta(`${tone} · ${res.data.provider} (${res.data.latencyMs}ms)`);
      toast.success('AI draft ready', `Generated ${tone} reply draft for review.`);
    } catch (err) {
      toast.error(
        'AI draft failed',
        err instanceof Error ? err.message : 'Unable to generate reply draft.',
      );
    } finally {
      setDraftingTone(null);
    }
  };

  const validateFile = (file: File): boolean => {
    if (attachments.length >= MAX_ATTACHMENTS_PER_REPLY) {
      toast.error('Attachment limit reached', `Up to ${MAX_ATTACHMENTS_PER_REPLY} attachments per reply.`);
      return false;
    }
    if (file.size > MAX_DIRECT_ATTACHMENT_BYTES) {
      toast.error('File too large', 'Attachments must be 5 MB or smaller.');
      return false;
    }
    if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error('Unsupported file type', 'Attach PDF, images, text/CSV, Word docs, or ZIP.');
      return false;
    }
    return true;
  };

  const handleDirectFileSelect = async (file: File | undefined) => {
    if (!file || !validateFile(file)) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = typeof reader.result === 'string' ? reader.result : '';
      setAttachments((prev) => [
        ...prev,
        {
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          mode: 'direct',
          contentBase64: base64,
        },
      ]);
      toast.info('File attached', `${file.name} (${formatBytes(file.size)})`);
    };
    reader.readAsDataURL(file);
  };

  const handleCloudinaryUpload = async (file: File | undefined) => {
    if (!file || !validateFile(file)) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await http.post<{
        url: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
      }>(API_ROUTES.ADMIN_UPLOAD, formData);

      setAttachments((prev) => [
        ...prev,
        {
          filename: res.data.filename,
          mimeType: res.data.mimeType,
          sizeBytes: res.data.sizeBytes,
          mode: 'cloudinary',
          url: res.data.url,
        },
      ]);
      toast.success('Uploaded to Cloudinary', 'Secure download link attached to reply.');
    } catch (err) {
      toast.error(
        'Cloudinary upload failed',
        err instanceof Error ? err.message : 'Try direct attachment (<= 5 MB) instead.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error('Incomplete reply', 'Please provide both a subject and message.');
      return;
    }

    setIsSending(true);
    try {
      const res = await http.post<QueryReplyResponseData>(
        API_ROUTES.ADMIN_QUERY_REPLY(query.id),
        {
          subject: subject.trim(),
          body: body.trim(),
          cc: parseEmailList(ccInput),
          bcc: parseEmailList(bccInput),
          attachments,
          ...(showSchedule && scheduledFor ? { scheduledFor: new Date(scheduledFor).toISOString() } : {}),
        },
      );

      onReplySent(res.data);

      if (res.data.scheduled) {
        toast.success('Reply scheduled', `Queued for ${new Date(scheduledFor).toLocaleString()}.`);
        setBody('');
        setAttachments([]);
        setScheduledFor('');
        setShowSchedule(false);
        setAiFlags([]);
      } else if (res.data.sent) {
        toast.success('Reply sent', `Delivered to ${query.email}.`);
        setBody('');
        setAttachments([]);
        setAiFlags([]);
      } else {
        toast.error(
          'Reply saved but delivery failed',
          res.data.reply.error || 'Use the Retry button on the thread once SMTP is configured.',
        );
      }
    } catch (err) {
      toast.error(
        'Could not send reply',
        err instanceof Error ? err.message : 'Please check recipients and try again.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-4 sm:p-5">
      {/* AI Draft & Template bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
            AI Draft:
          </span>
          {AI_REPLY_TONES.map((tone) => (
            <Button
              key={tone}
              variant="secondary"
              size="xs"
              isLoading={draftingTone === tone}
              disabled={draftingTone !== null || isSending}
              onClick={() => handleAiDraft(tone)}
              className="capitalize"
            >
              {tone}
            </Button>
          ))}
          {aiMeta && (
            <span className="text-[11px] text-[var(--text-muted)] tabular-numerals">
              {aiMeta}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Select
            aria-label="Insert reply template"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                handleApplyTemplate(e.target.value);
                e.target.value = '';
              }
            }}
            className="min-h-8 w-44 py-1 text-xs"
          >
            <option value="">Insert template...</option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </Select>
          <Button
            variant="ghost"
            size="xs"
            onClick={onOpenTemplates}
            leftIcon={<FileText className="h-3.5 w-3.5" />}
          >
            Manage
          </Button>
        </div>
      </div>

      {/* AI guardrail flags callout */}
      {aiFlags.length > 0 && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] p-3 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-center justify-between gap-2 font-semibold text-[var(--status-warning)]">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              Review before sending (dates / rates flagged)
            </span>
            <button
              type="button"
              onClick={() => setAiFlags([])}
              aria-label="Dismiss review flags"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
            {aiFlags.map((flag, idx) => (
              <li key={idx}>{flag}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Subject & CC/BCC toggles */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          disabled={isSending}
          placeholder="Reply subject (supports {{name}} and {{subject}})"
          aria-label="Reply subject"
          className="min-h-10 flex-1 text-xs"
        />
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setShowCcBcc((prev) => !prev)}
        >
          {showCcBcc ? 'Hide CC/BCC' : 'CC / BCC'}
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setShowSchedule((prev) => !prev)}
          leftIcon={<CalendarClock className="h-3.5 w-3.5" />}
        >
          {showSchedule ? 'Send Now' : 'Schedule'}
        </Button>
      </div>

      {showCcBcc && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            value={ccInput}
            onChange={(e) => setCcInput(e.target.value)}
            disabled={isSending}
            placeholder="CC emails (comma separated)"
            aria-label="CC email addresses"
            className="min-h-9 text-xs"
          />
          <Input
            value={bccInput}
            onChange={(e) => setBccInput(e.target.value)}
            disabled={isSending}
            placeholder="BCC emails (comma separated)"
            aria-label="BCC email addresses"
            className="min-h-9 text-xs"
          />
        </div>
      )}

      {showSchedule && (
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="schedule-send-input"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            Schedule send for:
          </label>
          <Input
            id="schedule-send-input"
            type="datetime-local"
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            disabled={isSending}
            className="min-h-9 w-auto text-xs"
          />
        </div>
      )}

      <RichTextEditor
        value={body}
        onChange={setBody}
        disabled={isSending}
        rows={6}
        placeholder={`Write your reply to ${query.name}... Supports {{name}} and {{subject}}.`}
      />

      {/* Attached files list */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {attachments.map((att, idx) => (
            <span
              key={`${att.filename}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
            >
              <Paperclip className="h-3 w-3 text-[var(--accent-teal)]" />
              <span className="max-w-[180px] truncate">{att.filename}</span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-numerals">
                ({formatBytes(att.sizeBytes)} · {att.mode})
              </span>
              <button
                type="button"
                onClick={() =>
                  setAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label={`Remove ${att.filename}`}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={directFileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              void handleDirectFileSelect(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={cloudinaryFileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              void handleCloudinaryUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            disabled={isSending}
            onClick={() => directFileRef.current?.click()}
            leftIcon={<Paperclip className="h-3.5 w-3.5" />}
          >
            Attach (&le; 5 MB)
          </Button>
          <Button
            variant="ghost"
            size="sm"
            isLoading={isUploading}
            disabled={isSending}
            onClick={() => cloudinaryFileRef.current?.click()}
            leftIcon={<CloudUpload className="h-3.5 w-3.5" />}
          >
            Cloudinary Link
          </Button>
        </div>

        <Button
          variant="primary"
          size="md"
          isLoading={isSending}
          onClick={handleSubmit}
          leftIcon={
            showSchedule && scheduledFor ? (
              <CalendarClock className="h-4 w-4" />
            ) : (
              <Send className="h-4 w-4" />
            )
          }
        >
          {showSchedule && scheduledFor ? 'Schedule Reply' : 'Send Reply'}
        </Button>
      </div>
    </div>
  );
}
