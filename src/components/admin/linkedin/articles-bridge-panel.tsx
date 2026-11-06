'use client';

import { useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Globe,
  Plus,
  Share2,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  EmptyState,
  FormField,
  Input,
  Modal,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import type { ArticleRecord } from '@/types/linkedin';

export interface ArticlesBridgePanelProps {
  articles: ArticleRecord[];
  onRefresh: () => void;
  onCreatePostForArticle: (article: ArticleRecord) => void;
}

function buildLinkedinArticleExport(article: ArticleRecord): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://abhishekgarg.dev';
  const cleaned = article.content
    .replace(/```[\s\S]*?```/g, (block) => {
      const inner = block.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '').trim();
      return `\n[Code]\n${inner}\n`;
    })
    .replace(/^#{1,6}\s+(.+)$/gm, (_m, heading: string) => `\n${heading.toUpperCase()}\n`)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const tags = article.tags
    .slice(0, 5)
    .map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, '')}`)
    .filter((t) => t.length > 1)
    .join(' ');

  return `${article.title}\n\n${article.excerpt}\n\n${cleaned}\n\nOriginally published on my portfolio: ${origin}/articles/${article.slug}${tags ? `\n\n${tags}` : ''}`;
}

export function ArticlesBridgePanel({
  articles,
  onRefresh,
  onCreatePostForArticle,
}: ArticlesBridgePanelProps) {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [exportArticle, setExportArticle] = useState<ArticleRecord | null>(null);
  const [copiedExport, setCopiedExport] = useState(false);

  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState<string[]>(['Next.js', 'AI Engineering']);

  const handleCreate = async (publishNow: boolean) => {
    if (!title.trim() || !excerpt.trim() || !content.trim()) {
      toast.error('Fill in article title, excerpt, and body.');
      return;
    }
    setSaving(true);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_ARTICLES, {
        title: title.trim(),
        excerpt: excerpt.trim(),
        content: content.trim(),
        tags,
        status: publishNow ? 'published' : 'draft',
      });
      toast.success(publishNow ? 'Article published to portfolio' : 'Article saved as draft');
      setCreateOpen(false);
      setTitle('');
      setExcerpt('');
      setContent('');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create article');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishToPortfolio = async (article: ArticleRecord) => {
    setPublishingId(article.id);
    try {
      const nextStatus = article.status === 'published' ? 'draft' : 'published';
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_ARTICLE_ITEM(article.id), {
        status: nextStatus,
      });
      toast.success(
        nextStatus === 'published'
          ? 'Article published to portfolio & added to My Activity ideas'
          : 'Article moved back to draft',
      );
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update article status');
    } finally {
      setPublishingId(null);
    }
  };

  const exportedText = exportArticle ? buildLinkedinArticleExport(exportArticle) : '';

  const handleCopyExport = async () => {
    if (!exportedText) return;
    await navigator.clipboard.writeText(exportedText);
    setCopiedExport(true);
    toast.success('Formatted LinkedIn article text copied to clipboard');
    window.setTimeout(() => setCopiedExport(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Portfolio Articles & LinkedIn Bridge
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Publish to portfolio, spin up a LinkedIn companion post, or export clean LinkedIn
            article text
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => setCreateOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          Write Article
        </Button>
      </div>

      {articles.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No articles yet"
          description="Write your first engineering article to publish to your portfolio and syndicate to LinkedIn."
          action={
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              Write Article
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {articles.map((article) => (
            <article
              key={article.id}
              className="flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={
                      article.status === 'published'
                        ? 'rounded-[var(--radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400'
                        : 'rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]'
                    }
                  >
                    {article.status === 'published' ? 'Published on Portfolio' : 'Draft'}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {new Date(article.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {article.title}
                </h3>
                <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {article.excerpt}
                </p>
                {article.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {article.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button
                  variant={article.status === 'published' ? 'ghost' : 'secondary'}
                  size="sm"
                  isLoading={publishingId === article.id}
                  onClick={() => handlePublishToPortfolio(article)}
                  leftIcon={<Globe className="h-3.5 w-3.5" />}
                >
                  {article.status === 'published' ? 'Unpublish' : 'Publish to portfolio'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onCreatePostForArticle(article)}
                  leftIcon={<Share2 className="h-3.5 w-3.5" />}
                >
                  Create LinkedIn post
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setExportArticle(article)}
                  leftIcon={<FileText className="h-3.5 w-3.5" />}
                >
                  Export LinkedIn text
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Write Portfolio & LinkedIn Article"
        description="Articles published here automatically appear in your My Activity LinkedIn idea feed."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              isLoading={saving}
              onClick={() => handleCreate(false)}
            >
              Save Draft
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={saving}
              onClick={() => handleCreate(true)}
            >
              Publish to portfolio
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label="Article Title" htmlFor="art-title" required>
            <Input
              id="art-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Designing Deterministic Guardrails for Multi-Provider LLM Systems"
            />
          </FormField>
          <FormField label="Short Excerpt" htmlFor="art-excerpt" required>
            <Textarea
              id="art-excerpt"
              rows={2}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="2-sentence summary shown on your portfolio and LinkedIn link card..."
            />
          </FormField>
          <FormField label="Markdown Content" htmlFor="art-content" required>
            <Textarea
              id="art-content"
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="## Why deterministic routing matters..."
            />
          </FormField>
          <FormField label="Tags">
            <TagInput value={tags} onChange={setTags} maxTags={8} />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={Boolean(exportArticle)}
        onClose={() => setExportArticle(null)}
        title="Export as LinkedIn Article Text"
        description="Cleanly formatted for LinkedIn's native Write Article editor (markdown symbols stripped, section headers preserved)."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setExportArticle(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCopyExport}
              leftIcon={
                copiedExport ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />
              }
            >
              {copiedExport ? 'Copied!' : 'Copy Formatted Article'}
            </Button>
          </>
        }
      >
        <Textarea rows={16} readOnly value={exportedText} className="font-mono text-xs" />
      </Modal>
    </div>
  );
}
