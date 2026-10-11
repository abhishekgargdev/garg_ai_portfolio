'use client';

import { useState } from 'react';
import Markdown from 'react-markdown';
import { ExternalLink, Monitor, Moon, Smartphone, Sun, Tablet } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button, Card, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { SectionConfig } from '@/types/section';

type ViewportFrame = 'mobile' | 'tablet' | 'desktop';
type PreviewTheme = 'dark' | 'light';

const FRAME_WIDTH: Record<ViewportFrame, string> = {
  mobile: 'max-w-[375px]',
  tablet: 'max-w-[768px]',
  desktop: 'max-w-full',
};

export interface LivePreviewTabProps {
  config: SectionConfig;
  draft: Record<string, unknown>;
}

export function LivePreviewTab({ config, draft }: LivePreviewTabProps) {
  const { toast } = useToast();
  const [frame, setFrame] = useState<ViewportFrame>('desktop');
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>('dark');
  const [minting, setMinting] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  const title = String(draft[config.titleField] ?? `Untitled ${config.singularLabel}`);
  const subtitle = config.subtitleField ? String(draft[config.subtitleField] ?? '') : '';
  const summary = typeof draft.summary === 'string' ? draft.summary : '';
  const category = typeof draft.category === 'string' ? draft.category : '';
  const tags = Array.isArray(draft.tags) ? (draft.tags as string[]) : [];

  const handleMintPreviewToken = async () => {
    setMinting(true);
    try {
      const res = await apiClient.post<{ token: string; url: string; expiresInSeconds: number }>(
        API_ROUTES.ADMIN_PREVIEW_TOKEN,
        {
          section: config.key,
          draft,
        },
      );
      setSignedUrl(res.data.url);
      toast({
        variant: 'success',
        title: 'Signed preview link ready (valid 15 min)',
        description: 'Click "Open full preview" to inspect the draft in a new tab.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to generate preview token',
        description: err instanceof Error ? err.message : 'Unable to create signed preview',
      });
    } finally {
      setMinting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Device Frame Switcher */}
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            {(
              [
                { id: 'mobile', label: 'Mobile', icon: Smartphone },
                { id: 'tablet', label: 'Tablet', icon: Tablet },
                { id: 'desktop', label: 'Desktop', icon: Monitor },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = frame === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFrame(item.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Light / Dark Preview Toggle */}
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            <button
              type="button"
              onClick={() => setPreviewTheme('dark')}
              aria-label="Preview in dark theme"
              className={cn(
                'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                previewTheme === 'dark'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Moon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dark</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewTheme('light')}
              aria-label="Preview in light theme"
              className={cn(
                'inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                previewTheme === 'light'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Sun className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Light</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={minting}
            onClick={handleMintPreviewToken}
          >
            {signedUrl ? 'Refresh preview link' : 'Prepare full preview'}
          </Button>
          {signedUrl && (
            <a
              href={signedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-gradient-to-r from-[#14B8A6] to-[#0EA5E9] px-3 text-xs font-semibold text-[#04101B] transition-opacity hover:opacity-95"
            >
              <span>Open full preview</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      <div
        data-theme={previewTheme}
        className={cn(
          'overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-[var(--text-primary)] sm:p-6',
          previewTheme === 'light' ? 'light' : 'dark',
        )}
      >
        <div className={cn('mx-auto w-full transition-all duration-200', FRAME_WIDTH[frame])}>
          {config.publicRenderer ? (
            config.publicRenderer(draft)
          ) : (
            <Card variant="gradientBorder" padding="lg">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>{config.singularLabel}</span>
                  {category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{category}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{draft.status === 'published' ? 'Published' : 'Draft Preview'}</span>
                </div>
                <h3 className="text-xl font-bold text-[var(--text-primary)]">{title}</h3>
                {subtitle && <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>}
                {summary && (
                  <div className="prose prose-sm dark:prose-invert max-w-none pt-1 text-[var(--text-secondary)]">
                    <Markdown>{summary}</Markdown>
                  </div>
                )}
                {tags.length > 0 && (
                  <p className="pt-2 text-xs text-[var(--text-muted)]">{tags.join(' · ')}</p>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
