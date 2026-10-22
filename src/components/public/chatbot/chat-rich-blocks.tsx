'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Briefcase,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
} from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { ChatQueryForm } from '@/components/public/chatbot/chat-query-form';
import type { ChatButtonEvent, ChatButtonItem, ChatRichBlock } from '@/types/chatbot';

export interface ChatRichBlocksProps {
  blocks: ChatRichBlock[];
  disabled?: boolean;
  onButtonEvent: (event: ChatButtonEvent, optimisticUserText?: string) => Promise<void>;
  onSendPrompt: (prompt: string) => Promise<void>;
  onResumeClicked: () => void;
  onAfterNavigate?: () => void;
}

function isSafeLink(url?: string | null): url is string {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/') || url.startsWith('#');
}

export function ChatRichBlocks({
  blocks,
  disabled = false,
  onButtonEvent,
  onSendPrompt,
  onResumeClicked,
  onAfterNavigate,
}: ChatRichBlocksProps) {
  const router = useRouter();

  const navigateTarget = (target: string) => {
    if (target.startsWith('/#') && typeof window !== 'undefined' && window.location.pathname === '/') {
      const id = target.slice(2);
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onAfterNavigate?.();
        return;
      }
    }
    router.push(target);
    onAfterNavigate?.();
  };

  const handleActionButton = async (btn: ChatButtonItem) => {
    if (btn.action === 'event') {
      await onButtonEvent({
        type: 'button',
        id: btn.id,
        payload: btn.payload,
      });
      return;
    }
    if (btn.action === 'prompt' && btn.target) {
      await onSendPrompt(btn.target);
      return;
    }
    if (btn.action === 'resume' && btn.target && isSafeLink(btn.target)) {
      onResumeClicked();
      const link = document.createElement('a');
      link.href = btn.target;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
      return;
    }
    if (btn.action === 'navigate' && btn.target && isSafeLink(btn.target)) {
      navigateTarget(btn.target);
      return;
    }
    if (btn.action === 'url' && btn.target && isSafeLink(btn.target)) {
      const link = document.createElement('a');
      link.href = btn.target;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
  };

  if (blocks.length === 0) return null;

  return (
    <div className="mt-2.5 space-y-2.5">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;

        if (block.type === 'text') {
          return (
            <p key={key} className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {block.content}
            </p>
          );
        }

        if (block.type === 'projectCard') {
          const { project } = block;
          return (
            <div
              key={key}
              className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]"
            >
              {project.coverUrl && isSafeLink(project.coverUrl) ? (
                <div className="relative h-28 w-full bg-[var(--bg-elevated)]">
                  <Image
                    src={project.coverUrl}
                    alt={project.title}
                    fill
                    sizes="340px"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
              ) : null}
              <div className="space-y-2 p-3">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                    {project.title}
                  </h4>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                    {project.tagline}
                  </p>
                </div>
                {project.techStack.length > 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {project.techStack.join(' · ')}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigateTarget(PUBLIC_ROUTES.PROJECT_DETAIL(project.slug))}
                    className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-sm)] accent-gradient-bg px-3 py-1.5 text-[11px] font-semibold text-[#050a14] transition-opacity hover:opacity-90"
                  >
                    <span>View details</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {isSafeLink(project.liveUrl) ? (
                    <a
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
                    >
                      <span>Live</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          );
        }

        if (block.type === 'skillChips') {
          return (
            <div
              key={key}
              className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3"
            >
              {block.groups.map((group) => (
                <div key={group.category} className="space-y-1">
                  <p className="text-[11px] font-semibold text-[var(--accent-teal)]">
                    {group.category}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {group.skills.map((s) => s.name).join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          );
        }

        if (block.type === 'experienceCard') {
          return (
            <div
              key={key}
              className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]"
            >
              {block.items.map((item, idx) => (
                <div key={`${item.company}-${idx}`} className="space-y-1 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                        <Briefcase className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" aria-hidden="true" />
                        <span className="truncate">{item.role}</span>
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {item.company}
                        {item.location ? ` · ${item.location}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                      {item.period}
                    </span>
                  </div>
                  {item.summary ? (
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {item.summary}
                    </p>
                  ) : null}
                  {item.technologies.length > 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.technologies.join(' · ')}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          );
        }

        if (block.type === 'articleCard') {
          const { article } = block;
          return (
            <div
              key={key}
              className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <FileText className="h-3.5 w-3.5 text-[var(--accent-sky)]" aria-hidden="true" />
                <span>{article.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{article.readingTime} min read</span>
              </div>
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">{article.title}</h4>
              <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {article.excerpt}
              </p>
              <button
                type="button"
                onClick={() => navigateTarget(PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug))}
                className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-teal)] hover:bg-[var(--bg-elevated)]"
              >
                <span>Read article</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        }

        if (block.type === 'contactCard') {
          return (
            <div
              key={key}
              className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs"
            >
              <p className="font-semibold text-[var(--text-primary)]">Contact &amp; Availability</p>
              <div className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                <p className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" aria-hidden="true" />
                  <a href={`mailto:${block.email}`} className="underline hover:text-[var(--text-primary)]">
                    {block.email}
                  </a>
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-sky)]" aria-hidden="true" />
                  <span>{block.location}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>{block.availability}</span>
                </p>
                {block.workingHoursNote ? (
                  <p className="text-[var(--text-muted)]">{block.workingHoursNote}</p>
                ) : null}
              </div>
              {block.socials.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {block.socials.map((s) => (
                    <a
                      key={s.label}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
                    >
                      <span>{s.label}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          );
        }

        if (block.type === 'buttons') {
          return (
            <div key={key} className="space-y-1.5">
              {block.title ? (
                <p className="text-[11px] font-medium text-[var(--text-muted)]">{block.title}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {block.buttons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleActionButton(btn)}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] disabled:opacity-50 ${
                      btn.variant === 'primary'
                        ? 'accent-gradient-bg font-semibold text-[#050a14]'
                        : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-accent)]'
                    }`}
                  >
                    {btn.action === 'resume' ? (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : null}
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === 'form') {
          return (
            <ChatQueryForm
              key={key}
              block={block}
              disabled={disabled}
              onButtonEvent={onButtonEvent}
            />
          );
        }

        return null;
      })}
    </div>
  );
}
