'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  Flame,
  Mail,
  PlusCircle,
  Save,
  Send,
  Target,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  Switch,
} from '@/components/ui';
import { ADMIN_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import type {
  AddDraftSkillInput,
  LearningProfileRecord,
  LearningProgressSummary,
} from '@/types/learning';

export interface ProgressDashboardProps {
  profile: LearningProfileRecord;
  progress: LearningProgressSummary;
  isSavingSettings: boolean;
  isAddingSkill: boolean;
  isSendingDigest: boolean;
  onSaveProgressSettings: (patch: {
    weeklyGoal: number;
    weeklyDigestEnabled: boolean;
    digestEmail: string;
  }) => void;
  onAddDraftSkill: (input: AddDraftSkillInput) => Promise<void>;
  onTriggerDigest: (
    previewOnly: boolean,
    toEmail?: string,
  ) => Promise<{ htmlPreview: string; subject: string; notice: string } | null>;
}

const HEATMAP_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]',
  1: 'bg-teal-900/60 border-teal-700/60',
  2: 'bg-teal-700/75 border-teal-500/70',
  3: 'bg-teal-500/85 border-teal-400',
  4: 'bg-sky-400 border-sky-300',
};

export function ProgressDashboard({
  profile,
  progress,
  isSavingSettings,
  isAddingSkill,
  isSendingDigest,
  onSaveProgressSettings,
  onAddDraftSkill,
  onTriggerDigest,
}: ProgressDashboardProps) {
  const [weeklyGoal, setWeeklyGoal] = useState(profile.weeklyGoal);
  const [digestEnabled, setDigestEnabled] = useState(profile.weeklyDigestEnabled);
  const [digestEmail, setDigestEmail] = useState(profile.digestEmail);

  const [skillName, setSkillName] = useState('');
  const [categoryName, setCategoryName] = useState('Recently Learned (Draft)');
  const [skillLevel, setSkillLevel] = useState(72);

  const [digestPreview, setDigestPreview] = useState<{
    subject: string;
    html: string;
    notice: string;
  } | null>(null);

  const weeklyPct = Math.min(
    100,
    Math.round((progress.completedThisWeek / Math.max(1, progress.weeklyGoal)) * 100),
  );

  // Organize 84 days into 12 columns of 7 days each (GitHub-style contribution heatmap)
  const weeks: Array<typeof progress.heatmap> = [];
  for (let i = 0; i < progress.heatmap.length; i += 7) {
    weeks.push(progress.heatmap.slice(i, i + 7));
  }

  const handleAddSkill = async () => {
    if (skillName.trim().length < 2) return;
    await onAddDraftSkill({
      skillName: skillName.trim(),
      categoryName: categoryName.trim() || 'Recently Learned (Draft)',
      level: skillLevel,
    });
    setSkillName('');
  };

  const handleDigestAction = async (previewOnly: boolean) => {
    const res = await onTriggerDigest(previewOnly, digestEmail.trim() || undefined);
    if (res && (previewOnly || res.htmlPreview)) {
      setDigestPreview({
        subject: res.subject,
        html: res.htmlPreview,
        notice: res.notice,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Flame className="h-4 w-4 text-[var(--status-warning)]" />
            <span>Current Streak</span>
          </div>
          <p className="tabular-numerals text-2xl font-bold text-[var(--text-primary)]">
            {progress.streakDays}d
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Longest: {progress.longestStreakDays} days
          </p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Target className="h-4 w-4 text-[var(--accent-solid)]" />
            <span>Weekly Goal</span>
          </div>
          <p className="tabular-numerals text-2xl font-bold text-[var(--text-primary)]">
            {progress.completedThisWeek} / {progress.weeklyGoal}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-accent-gradient transition-all"
              style={{ width: `${weeklyPct}%` }}
            />
          </div>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
            <span>Topics Completed</span>
          </div>
          <p className="tabular-numerals text-2xl font-bold text-[var(--text-primary)]">
            {progress.totalCompleted}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Out of {progress.totalTopics} total tracked
          </p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Award className="h-4 w-4 text-sky-400" />
            <span>Average Quiz Score</span>
          </div>
          <p className="tabular-numerals text-2xl font-bold text-[var(--text-primary)]">
            {progress.averageQuizScore !== null ? `${progress.averageQuizScore}%` : '—'}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {progress.dueForReviewCount} due for spaced review
          </p>
        </Card>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              12-Week Learning Activity Heatmap
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Daily completed topics across the last 84 days (IST).
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={cn(
                  'h-3 w-3 rounded-[3px] border',
                  HEATMAP_LEVEL_CLASSES[lvl],
                )}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {week.map((day) => (
                  <div
                    key={day.dateKey}
                    title={`${day.dateKey}: ${day.count} topic${day.count === 1 ? '' : 's'} completed`}
                    className={cn(
                      'h-4 w-4 rounded-[4px] border transition-transform hover:scale-110',
                      HEATMAP_LEVEL_CLASSES[day.level],
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-warning)]">
            <AlertTriangle className="h-4 w-4" />
            <span>Weak Topics &amp; Revisits ({progress.weakTopics.length})</span>
          </div>
          {progress.weakTopics.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No weak topics flagged right now. Complete quizzes (&lt;75%) or scheduled revisits
              will surface here automatically.
            </p>
          ) : (
            <div className="space-y-2">
              {progress.weakTopics.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.domain}
                      {item.quizScore !== null ? ` · Quiz ${item.quizScore}%` : ' · Due for revisit'}
                    </p>
                  </div>
                  <Link
                    href={ADMIN_ROUTES.LEARNING_TOPIC(item.id)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--accent-solid)] hover:border-[var(--border-accent)]"
                  >
                    Review
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-[var(--accent-solid)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Add Learned Skill to Skills Section (Draft Only)
            </h3>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Creates an unpublished draft skill in your portfolio Skills CMS so you can review it
            before publishing publicly.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Skill Name" htmlFor="draft-skill-name">
              <Input
                id="draft-skill-name"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder="e.g., Model Context Protocol (MCP)"
              />
            </FormField>
            <FormField label="Draft Category" htmlFor="draft-skill-cat">
              <Input
                id="draft-skill-cat"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Initial Proficiency: {skillLevel}%</span>
              <input
                type="range"
                min={20}
                max={95}
                value={skillLevel}
                onChange={(e) => setSkillLevel(Number(e.target.value))}
                className="w-28 accent-[var(--accent-solid)] cursor-pointer"
              />
            </label>
            <Button
              variant="primary"
              size="sm"
              disabled={skillName.trim().length < 2}
              isLoading={isAddingSkill}
              leftIcon={<PlusCircle className="h-3.5 w-3.5" />}
              onClick={() => void handleAddSkill()}
            >
              Add as Draft Skill
            </Button>
          </div>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--accent-solid)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Weekly Goal &amp; Digest Email (EJS Template)
            </h3>
          </div>
          {profile.lastDigestSentAt && (
            <Badge variant="neutral">
              Last sent {new Date(profile.lastDigestSentAt).toLocaleDateString()}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FormField label="Weekly Completed Topics Goal" htmlFor="learning-weekly-goal">
            <Input
              id="learning-weekly-goal"
              type="number"
              min={1}
              max={35}
              value={weeklyGoal}
              onChange={(e) =>
                setWeeklyGoal(Math.max(1, Math.min(35, Number(e.target.value) || 1)))
              }
            />
          </FormField>

          <FormField label="Digest Recipient Email (Optional)" htmlFor="learning-digest-email">
            <Input
              id="learning-digest-email"
              type="email"
              value={digestEmail}
              onChange={(e) => setDigestEmail(e.target.value)}
              placeholder="Defaults to ADMIN_EMAIL"
            />
          </FormField>

          <div className="flex items-end pb-1">
            <Switch
              id="learning-digest-toggle"
              checked={digestEnabled}
              onChange={setDigestEnabled}
              label="Enable weekly digest email"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            isLoading={isSavingSettings}
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={() =>
              onSaveProgressSettings({
                weeklyGoal,
                weeklyDigestEnabled: digestEnabled,
                digestEmail,
              })
            }
          >
            Save Preferences
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={isSendingDigest}
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => void handleDigestAction(true)}
          >
            Preview EJS Digest
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSendingDigest}
            leftIcon={<Send className="h-3.5 w-3.5" />}
            onClick={() => void handleDigestAction(false)}
          >
            Send Weekly Digest Now
          </Button>
        </div>
      </Card>

      <Modal
        open={Boolean(digestPreview)}
        onClose={() => setDigestPreview(null)}
        title={digestPreview?.subject ?? 'Weekly Digest Preview'}
        description={digestPreview?.notice}
        size="xl"
      >
        {digestPreview && (
          <iframe
            title="Weekly learning digest email preview"
            srcDoc={digestPreview.html}
            sandbox=""
            className="h-[520px] w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[#050A14]"
          />
        )}
      </Modal>
    </div>
  );
}
