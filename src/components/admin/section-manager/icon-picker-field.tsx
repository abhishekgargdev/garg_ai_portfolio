'use client';

import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Code2,
  Cpu,
  Database,
  Github,
  Globe,
  Layers,
  Linkedin,
  Mail,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  Youtube,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FieldOption } from '@/types/section';

const ICON_PREVIEW_MAP: Record<string, LucideIcon> = {
  cpu: Cpu,
  layers: Layers,
  server: Server,
  database: Database,
  shield: ShieldCheck,
  sparkles: Sparkles,
  zap: Zap,
  code: Code2,
  workflow: Workflow,
  globe: Globe,
  github: Github,
  linkedin: Linkedin,
  email: Mail,
  mail: Mail,
  x: Globe,
  website: Globe,
  youtube: Youtube,
  react: Code2,
  nextjs: Layers,
  nodejs: Server,
  typescript: Terminal,
  mongodb: Database,
  postgresql: Database,
  docker: Layers,
  aws: Globe,
  tailwind: Sparkles,
  ai: Cpu,
  redis: Zap,
  git: Workflow,
  briefcase: Briefcase,
  award: Award,
  book: BookOpen,
};

const DEFAULT_ICON_OPTIONS: FieldOption[] = [
  { label: 'Code', value: 'code' },
  { label: 'AI / CPU', value: 'cpu' },
  { label: 'Layers', value: 'layers' },
  { label: 'Server', value: 'server' },
  { label: 'Database', value: 'database' },
  { label: 'Shield', value: 'shield' },
  { label: 'Sparkles', value: 'sparkles' },
  { label: 'Zap', value: 'zap' },
  { label: 'Workflow', value: 'workflow' },
  { label: 'Globe', value: 'globe' },
  { label: 'Briefcase', value: 'briefcase' },
  { label: 'Award', value: 'award' },
  { label: 'Book', value: 'book' },
];

export interface IconPickerFieldProps {
  value: string;
  onChange: (next: string) => void;
  options?: FieldOption[];
  disabled?: boolean;
}

export function IconPickerField({
  value,
  onChange,
  options,
  disabled = false,
}: IconPickerFieldProps) {
  const [query, setQuery] = useState('');
  const list = options && options.length > 0 ? options : DEFAULT_ICON_OPTIONS;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [list, query]);

  const ActiveIcon = ICON_PREVIEW_MAP[value.toLowerCase()] ?? Code2;

  return (
    <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
          <ActiveIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search icons..."
            aria-label="Search icons"
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid max-h-36 grid-cols-3 gap-1.5 overflow-y-auto sm:grid-cols-4">
        {filtered.map((opt) => {
          const Icon = ICON_PREVIEW_MAP[opt.value.toLowerCase()] ?? Code2;
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange(opt.value)}
              className={cn(
                'flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-1.5 text-left text-xs transition-colors cursor-pointer disabled:opacity-50',
                active
                  ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">
            No matching icons
          </p>
        )}
      </div>
    </div>
  );
}
