'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Clock,
  CornerDownLeft,
  Download,
  FileText,
  FolderKanban,
  Mail,
  MessageCircle,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import {
  COMMAND_PALETTE_RECENT_STORAGE_KEY,
  MAX_COMMAND_RECENT_ITEMS,
} from '@/constants/navigation';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { usePwa } from '@/components/pwa';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { filterCommandPaletteItems } from '@/lib/navigation/filter';
import { downloadResumePdfClient } from '@/lib/resume/client-pdf-download';
import { cn } from '@/lib/utils';
import type {
  CommandItemCategory,
  CommandPaletteItem,
  PublicSearchIndexDto,
  ResolvedNavItem,
} from '@/types/navigation';
import { resolveNavIcon } from './nav-icons';

export interface CommandPaletteProps {
  open: boolean;
  items: readonly ResolvedNavItem[];
  isHome: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onNavigateItem: (item: ResolvedNavItem) => void;
  onOpenChatbot: () => void;
}

const CATEGORY_LABELS: Record<CommandItemCategory, string> = {
  recent: 'Recent',
  section: 'Sections',
  project: 'Projects',
  article: 'Articles',
  action: 'Quick Actions',
};

const CATEGORY_ORDER: readonly CommandItemCategory[] = [
  'recent',
  'section',
  'project',
  'article',
  'action',
];

function readRecentIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMMAND_PALETTE_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_COMMAND_RECENT_ITEMS);
  } catch {
    return [];
  }
}

function saveRecentId(id: string): string[] {
  const existing = readRecentIds().filter((item) => item !== id);
  const next = [id, ...existing].slice(0, MAX_COMMAND_RECENT_ITEMS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMMAND_PALETTE_RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/**
 * Lazy-loaded Command Palette modal (Ctrl/Cmd+K) with fuzzy search across portfolio sections,
 * projects, articles, and public actions. Never exposes admin routes or admin actions.
 */
export default function CommandPalette({
  open,
  items,
  isHome,
  reducedMotion,
  onClose,
  onNavigateItem,
  onOpenChatbot,
}: CommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const pwa = usePwa();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const { data: searchIndex } = useApi<PublicSearchIndexDto>(
    open ? API_ROUTES.PUBLIC_NAVIGATION_INDEX : null,
    { dedupingInterval: 60_000 },
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setRecentIds(readRecentIds());
    const rafId = window.requestAnimationFrame(() => inputRef.current?.focus());
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const allCommands = useMemo<CommandPaletteItem[]>(() => {
    const sectionCommands: CommandPaletteItem[] = items.map((item) => ({
      id: `section:${item.key}`,
      label: item.label,
      description: item.description || `Jump to ${item.label}`,
      category: 'section',
      icon: item.icon,
      keywords: [item.key, item.group, item.label],
      href: item.href,
      sectionId: item.sectionId,
    }));

    const projectCommands: CommandPaletteItem[] = (searchIndex?.projects ?? []).map((project) => ({
      id: `project:${project.slug}`,
      label: project.title,
      description: project.summary,
      category: 'project',
      icon: 'folder',
      keywords: ['project', 'case study', ...project.tags],
      href: PUBLIC_ROUTES.PROJECT_DETAIL(project.slug),
    }));

    const articleCommands: CommandPaletteItem[] = (searchIndex?.articles ?? []).map((article) => ({
      id: `article:${article.slug}`,
      label: article.title,
      description: article.summary,
      category: 'article',
      icon: 'file-text',
      keywords: ['article', 'blog', 'writing', ...article.tags],
      href: PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug),
    }));

    // Public-only actions (intentionally excludes any admin routes/actions)
    const actionCommands: CommandPaletteItem[] = [
      {
        id: 'action:download-resume',
        label: 'Download Resume (PDF)',
        description: 'Open or download Abhishek Garg’s latest PDF resume',
        category: 'action',
        icon: 'file-text',
        keywords: ['resume', 'cv', 'pdf', 'download'],
        actionId: 'download-resume',
      },
      {
        id: 'action:contact',
        label: 'Contact Abhishek',
        description: 'Jump directly to the contact form and channels',
        category: 'action',
        icon: 'mail',
        keywords: ['contact', 'email', 'hire', 'message', 'reach out'],
        actionId: 'contact',
      },
      {
        id: 'action:open-chatbot',
        label: 'Ask the Assistant',
        description: 'Open the portfolio AI assistant for instant Q&A',
        category: 'action',
        icon: 'sparkles',
        keywords: ['assistant', 'chat', 'ai', 'ask', 'bot'],
        actionId: 'open-chatbot',
      },
      {
        id: 'action:toggle-theme',
        label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        description: 'Toggle between dark and light portfolio appearance',
        category: 'action',
        icon: 'compass',
        keywords: ['theme', 'dark', 'light', 'appearance', 'mode'],
        actionId: 'toggle-theme',
      },
      ...(!pwa?.isStandalone
        ? [
            {
              id: 'action:install-app',
              label: 'Install App',
              description: 'Install Abhishek Garg Portfolio for offline reading and quick launch',
              category: 'action' as const,
              icon: 'sparkles' as const,
              keywords: ['install', 'pwa', 'app', 'offline', 'home screen'],
              actionId: 'install-app' as const,
            },
          ]
        : []),
    ];

    return [...sectionCommands, ...projectCommands, ...articleCommands, ...actionCommands];
  }, [items, pwa?.isStandalone, searchIndex, theme]);

  const groupedResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      const commandMap = new Map(allCommands.map((cmd) => [cmd.id, cmd]));
      const recentCommands: CommandPaletteItem[] = recentIds
        .map((id) => commandMap.get(id))
        .filter((cmd): cmd is CommandPaletteItem => Boolean(cmd))
        .map((cmd) => ({ ...cmd, category: 'recent' as const }));

      const groups: Array<{ category: CommandItemCategory; items: CommandPaletteItem[] }> = [];
      if (recentCommands.length > 0) {
        groups.push({ category: 'recent', items: recentCommands });
      }

      for (const cat of ['section', 'project', 'article', 'action'] as const) {
        const list = allCommands.filter((c) => c.category === cat).slice(0, cat === 'section' ? 8 : 5);
        if (list.length > 0) groups.push({ category: cat, items: list });
      }
      return groups;
    }

    const filtered = filterCommandPaletteItems(allCommands, trimmed);
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: filtered.filter((item) => item.category === category),
    })).filter((group) => group.items.length > 0);
  }, [allCommands, query, recentIds]);

  const flatResults = useMemo(
    () => groupedResults.flatMap((group) => group.items),
    [groupedResults],
  );

  const safeSelectedIndex = flatResults.length === 0 ? -1 : Math.min(selectedIndex, flatResults.length - 1);

  const executeCommand = useCallback(
    (cmd: CommandPaletteItem) => {
      setRecentIds(saveRecentId(cmd.id));
      onClose();

      if (cmd.actionId === 'download-resume') {
        void downloadResumePdfClient();
        return;
      }
      if (cmd.actionId === 'open-chatbot') {
        onOpenChatbot();
        return;
      }
      if (cmd.actionId === 'toggle-theme') {
        toggleTheme();
        return;
      }
      if (cmd.actionId === 'install-app') {
        void pwa?.triggerInstall();
        return;
      }
      if (cmd.actionId === 'contact') {
        const contactItem = items.find((i) => i.key === 'contact');
        if (contactItem) {
          onNavigateItem(contactItem);
        } else {
          router.push(PUBLIC_ROUTES.CONTACT);
        }
        return;
      }

      if (cmd.category === 'section' || cmd.id.startsWith('section:')) {
        const key = cmd.id.replace('section:', '');
        const match = items.find((i) => i.key === key);
        if (match) {
          onNavigateItem(match);
          return;
        }
      }

      if (cmd.href) {
        if (cmd.href.startsWith('#') && isHome) {
          const el = document.getElementById(cmd.href.slice(1));
          el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
        } else {
          router.push(cmd.href);
        }
      }
    },
    [items, isHome, onClose, onNavigateItem, onOpenChatbot, pwa, reducedMotion, router, toggleTheme],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatResults.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % flatResults.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatResults.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length);
      }
      return;
    }
    if (event.key === 'Enter' && safeSelectedIndex >= 0 && flatResults[safeSelectedIndex]) {
      event.preventDefault();
      executeCommand(flatResults[safeSelectedIndex]);
      return;
    }
    if (event.key === 'Tab' && dialogRef.current) {
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'input:not([disabled]), button:not([disabled])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const renderCommandIcon = (cmd: CommandPaletteItem) => {
    if (cmd.category === 'recent') return <Clock className="h-4 w-4" aria-hidden="true" />;
    if (cmd.category === 'project') return <FolderKanban className="h-4 w-4" aria-hidden="true" />;
    if (cmd.category === 'article') return <FileText className="h-4 w-4" aria-hidden="true" />;
    if (cmd.actionId === 'download-resume') return <Download className="h-4 w-4" aria-hidden="true" />;
    if (cmd.actionId === 'open-chatbot') return <MessageCircle className="h-4 w-4" aria-hidden="true" />;
    if (cmd.actionId === 'contact') return <Mail className="h-4 w-4" aria-hidden="true" />;
    if (cmd.actionId === 'toggle-theme') {
      return theme === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      );
    }
    const Icon = resolveNavIcon(cmd.icon);
    return <Icon className="h-4 w-4" aria-hidden="true" />;
  };

  const activeDescendantId =
    safeSelectedIndex >= 0 && flatResults[safeSelectedIndex]
      ? `cmd-opt-${flatResults[safeSelectedIndex].id}`
      : undefined;

  let runningIndex = -1;

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]"
          onKeyDown={handleKeyDown}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 shadow-[var(--shadow-elevated)] backdrop-blur-2xl"
          >
            {/* Search Combobox Header */}
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="command-palette-listbox"
                aria-activedescendant={activeDescendantId}
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search sections, projects, articles, or actions..."
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Results Listbox */}
            <div
              id="command-palette-listbox"
              role="listbox"
              aria-label="Search results"
              className="max-h-[55vh] overflow-y-auto p-2"
            >
              {groupedResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-[var(--text-muted)]">
                  No matching sections, projects, or articles for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                groupedResults.map((group) => (
                  <div key={group.category} className="mb-2 last:mb-0">
                    <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {CATEGORY_LABELS[group.category]}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((cmd) => {
                        runningIndex += 1;
                        const itemIndex = runningIndex;
                        const isSelected = itemIndex === safeSelectedIndex;

                        return (
                          <button
                            key={`${group.category}:${cmd.id}`}
                            id={`cmd-opt-${cmd.id}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setSelectedIndex(itemIndex)}
                            onClick={() => executeCommand(cmd)}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/70',
                            )}
                          >
                            <span
                              className={cn(
                                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border',
                                isSelected
                                  ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-teal)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]',
                              )}
                            >
                              {renderCommandIcon(cmd)}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                                {cmd.label}
                              </span>
                              <span className="block truncate text-xs text-[var(--text-muted)]">
                                {cmd.description}
                              </span>
                            </span>
                            {isSelected ? (
                              <CornerDownLeft
                                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer hints */}
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-4 py-2 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
                <span>Esc Close</span>
              </div>
              <span>{flatResults.length} results</span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
