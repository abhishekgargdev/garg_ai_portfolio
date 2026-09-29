'use client';

import { isValidElement, useCallback, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { Check, Copy } from 'lucide-react';
import { slugifyHeading } from '@/lib/articles';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { useToast } from '@/components/ui/toast';

const ARTICLE_SANITIZE_SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ['className', /^language-./, /^hljs/]],
    span: [...(defaultSchema.attributes?.span ?? []), ['className', /^hljs/]],
    h2: [...(defaultSchema.attributes?.h2 ?? []), 'id'],
    h3: [...(defaultSchema.attributes?.h3 ?? []), 'id'],
  },
};

function extractPlainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
}

function ArticleCodeBlock({ children }: { children?: ReactNode }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  let language = 'code';
  if (isValidElement<{ className?: string }>(children) && children.props.className) {
    const match = /language-([a-zA-Z0-9_-]+)/.exec(children.props.className);
    if (match?.[1]) {
      language = match[1];
    }
  }

  const rawCode = extractPlainText(children).replace(/\n$/, '');

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      toast({ variant: 'success', title: 'Code copied to clipboard' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ variant: 'error', title: 'Could not copy code' });
    }
  }, [rawCode, toast]);

  return (
    <div className="my-6 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[#070E1D] shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/75 px-4 py-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code snippet"
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-teal-300"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13.5px] leading-relaxed text-slate-100">
        {children}
      </pre>
    </div>
  );
}

export interface ArticleMarkdownProps {
  content: string;
}

/**
 * Renders sanitized GitHub-Flavored Markdown with syntax-highlighted code blocks,
 * copy buttons, and deterministic heading anchors matching `extractArticleHeadings`.
 */
export function ArticleMarkdown({ content }: ArticleMarkdownProps) {
  const seenCounts = new Map<string, number>();

  const resolveHeadingId = (children: ReactNode): string => {
    const text = extractPlainText(children).trim();
    const base = slugifyHeading(text) || 'section';
    const count = seenCounts.get(base) ?? 0;
    seenCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  return (
    <div className="space-y-5 text-[16px] leading-[1.8] text-[var(--text-secondary)]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeHighlight,
          [rehypeSanitize, ARTICLE_SANITIZE_SCHEMA],
        ]}
        components={{
          h2: ({ children }) => {
            const id = resolveHeadingId(children);
            return (
              <h2
                id={id}
                className="scroll-mt-24 pt-6 text-2xl font-bold tracking-tight text-[var(--text-primary)]"
              >
                {children}
              </h2>
            );
          },
          h3: ({ children }) => {
            const id = resolveHeadingId(children);
            return (
              <h3
                id={id}
                className="scroll-mt-24 pt-4 text-xl font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {children}
              </h3>
            );
          },
          p: ({ children }) => <p className="leading-[1.8]">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-2 pl-6 marker:text-[var(--accent-solid)]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-[var(--accent-solid)]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.75]">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-6 rounded-r-[var(--radius-md)] border-l-4 border-[var(--accent-solid)] bg-[var(--accent-soft)]/50 px-5 py-3.5 text-[var(--text-primary)]">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => {
            const safeHref =
              href && (href.startsWith('/') || href.startsWith('#') || isSafeHttpUrl(href))
                ? href
                : '#';
            const isExternal = safeHref.startsWith('http');
            return (
              <a
                href={safeHref}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className="font-medium text-[var(--accent-solid)] underline decoration-[var(--border-accent)] underline-offset-4 transition-colors hover:text-[var(--accent-to)]"
              >
                {children}
              </a>
            );
          },
          pre: ({ children }) => <ArticleCodeBlock>{children}</ArticleCodeBlock>,
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className && /(language-|hljs)/.test(className));
            if (isBlock) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[0.875em] font-medium text-[var(--accent-solid)]"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-6 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[var(--bg-elevated)] text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-[var(--border-subtle)] px-4 py-3">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[var(--border-subtle)] px-4 py-3 text-[var(--text-secondary)]">
              {children}
            </td>
          ),
          hr: () => <hr className="my-8 border-[var(--border-subtle)]" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
