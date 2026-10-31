'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Select,
} from '@/components/ui';
import {
  LEARNING_COACH_STATUSES,
  LEARNING_TOPIC_CATEGORIES,
  LEARNING_TOPIC_CATEGORY_LABELS,
  type LearningCoachStatus,
} from '@/constants/learning';
import { ADMIN_ROUTES } from '@/constants/routes';
import type { DailyTopicMix, LearningTopicRecord } from '@/types/learning';

export interface DailyTopicsPanelProps {
  todayDateKey: string;
  todayTopics: LearningTopicRecord[];
  dueReviewTopics: LearningTopicRecord[];
  allTopics: LearningTopicRecord[];
  dailyMix: DailyTopicMix;
  isGenerating: boolean;
  isSavingMix: boolean;
  onSaveMix: (mix: DailyTopicMix) => void;
  onGenerateTopics: (mix: DailyTopicMix, force: boolean) => void;
  onQuickStatusChange: (topicId: string, status: LearningCoachStatus) => void;
  onDeleteTopic: (topicId: string) => Promise<void>;
}

const STATUS_BADGE_VARIANT: Record<
  LearningCoachStatus,
  'neutral' | 'accent' | 'success' | 'warning'
> = {
  new: 'neutral',
  learning: 'accent',
  done: 'success',
  revisit: 'warning',
};

export function DailyTopicsPanel({
  todayDateKey,
  todayTopics,
  dueReviewTopics,
  allTopics,
  dailyMix,
  isGenerating,
  isSavingMix,
  onSaveMix,
  onGenerateTopics,
  onQuickStatusChange,
  onDeleteTopic,
}: DailyTopicsPanelProps) {
  const [mix, setMix] = useState<DailyTopicMix>(dailyMix);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<LearningTopicRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const totalMix =
    mix.currentStack + mix.systemDesign + mix.emergingTech + mix.targetCompany;

  const filteredHistory = allTopics.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
    const q = query.trim().toLowerCase();
    if (
      q &&
      !item.title.toLowerCase().includes(q) &&
      !item.domain.toLowerCase().includes(q) &&
      !item.why.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteTopic(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Daily Topic Generator ({todayDateKey} IST)
              </h2>
              <Badge variant="accent">Auto-Cron 06:00 IST</Badge>
              <Badge variant="neutral">Spaced Repetition: 3d · 7d · 21d</Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Configure your daily category mix. Never repeats completed topics and automatically
              surfaces due revisits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={totalMix < 1 || totalMix > 8}
              isLoading={isSavingMix}
              onClick={() => onSaveMix(mix)}
            >
              Save Mix ({totalMix})
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={totalMix < 1 || totalMix > 8}
              isLoading={isGenerating}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => onGenerateTopics(mix, todayTopics.length > 0)}
            >
              {todayTopics.length > 0
                ? `Generate ${totalMix} Fresh Topics`
                : `Generate Today's ${totalMix} Topics`}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FormField label="Current Stack" htmlFor="mix-current">
            <Input
              id="mix-current"
              type="number"
              min={0}
              max={5}
              value={mix.currentStack}
              onChange={(e) =>
                setMix({ ...mix, currentStack: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })
              }
            />
          </FormField>
          <FormField label="System Design" htmlFor="mix-sd">
            <Input
              id="mix-sd"
              type="number"
              min={0}
              max={5}
              value={mix.systemDesign}
              onChange={(e) =>
                setMix({ ...mix, systemDesign: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })
              }
            />
          </FormField>
          <FormField label="Emerging Tech" htmlFor="mix-emerging">
            <Input
              id="mix-emerging"
              type="number"
              min={0}
              max={5}
              value={mix.emergingTech}
              onChange={(e) =>
                setMix({ ...mix, emergingTech: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })
              }
            />
          </FormField>
          <FormField label="Target Company" htmlFor="mix-target">
            <Input
              id="mix-target"
              type="number"
              min={0}
              max={5}
              value={mix.targetCompany}
              onChange={(e) =>
                setMix({ ...mix, targetCompany: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })
              }
            />
          </FormField>
        </div>
      </Card>

      {dueReviewTopics.length > 0 && (
        <Card className="space-y-3 border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)]/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-warning)]">
            <CalendarClock className="h-4 w-4" />
            <span>Spaced Repetition Due Today ({dueReviewTopics.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {dueReviewTopics.map((topic) => (
              <div
                key={topic.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {topic.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Stage {topic.reviewStage} review · {topic.domain}
                    {topic.quizScore !== null ? ` · Last Quiz ${topic.quizScore}%` : ''}
                  </p>
                </div>
                <Link
                  href={ADMIN_ROUTES.LEARNING_TOPIC(topic.id)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] bg-accent-gradient px-3 text-xs font-semibold text-slate-950"
                >
                  Revisit
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Today&apos;s Queue ({todayTopics.length})
          </h3>
          {todayTopics.length > 0 && (
            <span className="text-xs text-[var(--text-muted)]">
              {todayTopics.filter((t) => t.status === 'done').length} / {todayTopics.length} done
            </span>
          )}
        </div>

        {todayTopics.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-6 w-6" />}
            title="No topics queued for today yet"
            description="Generate your personalized 5 topics grounded in your skills, projects, weak domains, and target company tech stacks."
            action={
              <Button
                variant="primary"
                size="sm"
                isLoading={isGenerating}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => onGenerateTopics(mix, false)}
              >
                Generate Today&apos;s {totalMix} Topics
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {todayTopics.map((topic) => (
              <Card key={topic.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={ADMIN_ROUTES.LEARNING_TOPIC(topic.id)}
                      className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-solid)] transition-colors"
                    >
                      {topic.title}
                    </Link>
                    <Badge variant={STATUS_BADGE_VARIANT[topic.status]}>{topic.status}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="accent">
                      {LEARNING_TOPIC_CATEGORY_LABELS[topic.category]}
                    </Badge>
                    <Badge variant="neutral">{topic.domain}</Badge>
                    <Badge variant="neutral">{topic.difficulty}</Badge>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Clock className="h-3 w-3" />
                      {topic.estimatedMinutes}m
                    </span>
                    {topic.quizScore !== null && (
                      <Badge variant={topic.quizScore >= 75 ? 'success' : 'warning'}>
                        Quiz: {topic.quizScore}%
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {topic.why}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center gap-1.5">
                    {topic.status !== 'done' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => onQuickStatusChange(topic.id, 'done')}
                      >
                        Mark Done
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                        onClick={() => onQuickStatusChange(topic.id, 'revisit')}
                      >
                        Revisit
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${topic.title}`}
                      onClick={() => setPendingDelete(topic)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                    </Button>
                  </div>

                  <Link
                    href={ADMIN_ROUTES.LEARNING_TOPIC(topic.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-accent-gradient px-3.5 text-xs font-semibold text-slate-950"
                  >
                    {topic.lesson ? 'Open Lesson' : 'Teach Me'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {allTopics.length > 0 && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Topic History &amp; Spaced Repetition Bank ({filteredHistory.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search topics..."
                  aria-label="Search topic history"
                  className="pl-8 text-xs"
                />
              </div>
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Statuses' },
                  ...LEARNING_COACH_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
              />
              <Select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...LEARNING_TOPIC_CATEGORIES.map((c) => ({
                    value: c,
                    label: LEARNING_TOPIC_CATEGORY_LABELS[c],
                  })),
                ]}
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredHistory.slice(0, 30).map((topic) => (
              <div
                key={topic.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={ADMIN_ROUTES.LEARNING_TOPIC(topic.id)}
                      className="truncate text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-solid)]"
                    >
                      {topic.title}
                    </Link>
                    <Badge variant={STATUS_BADGE_VARIANT[topic.status]}>{topic.status}</Badge>
                    <Badge variant="neutral">{topic.domain}</Badge>
                    {topic.quizScore !== null && (
                      <Badge variant={topic.quizScore >= 75 ? 'success' : 'warning'}>
                        {topic.quizScore}%
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Scheduled {topic.scheduledDate}
                    {topic.nextReviewAt
                      ? ` · Next review ${new Date(topic.nextReviewAt).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>

                <Link
                  href={ADMIN_ROUTES.LEARNING_TOPIC(topic.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
                >
                  Open
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Learning Topic?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.title}" along with its lesson, quiz answers, and notes?`
            : ''
        }
        confirmLabel="Delete Topic"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
