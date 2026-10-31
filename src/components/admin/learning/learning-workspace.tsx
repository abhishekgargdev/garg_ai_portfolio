'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  Flame,
  Radar,
} from 'lucide-react';
import { Badge, ErrorState, Tabs, useToast } from '@/components/ui';
import type { LearningCoachStatus } from '@/constants/learning';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  AddDraftSkillInput,
  DailyTopicMix,
  DomainRating,
  LearningProfileRecord,
  LearningTopicRecord,
  LearningWorkspacePayload,
  SystemDesignAttemptRecord,
  SystemDesignSubmitInput,
} from '@/types/learning';
import { DailyTopicsPanel } from './daily-topics-panel';
import { LearningWorkspaceSkeleton } from './learning-skeleton';
import { ProgressDashboard } from './progress-dashboard';
import { SkillGapRadar } from './skill-gap-radar';
import { SystemDesignTrack } from './system-design-track';

type LearningTab = 'daily' | 'radar' | 'system-design' | 'progress';

export function LearningWorkspace() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<LearningTab>('daily');
  const [workspace, setWorkspace] = useState<LearningWorkspacePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isGeneratingTopics, setIsGeneratingTopics] = useState(false);
  const [isSubmittingDesign, setIsSubmittingDesign] = useState(false);
  const [isAddingSkill, setIsAddingSkill] = useState(false);
  const [isSendingDigest, setIsSendingDigest] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await http.get<LearningWorkspacePayload>(API_ROUTES.ADMIN_LEARNING);
      setWorkspace(res.data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load learning coach.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleRunGapAnalysis = async () => {
    setIsAnalyzing(true);
    try {
      const res = await http.post<LearningProfileRecord>(
        API_ROUTES.ADMIN_LEARNING_GAP_ANALYSIS,
        {},
        { timeoutMs: 60_000 },
      );
      setWorkspace((prev) => (prev ? { ...prev, profile: res.data } : prev));
      toast({
        title: 'Skill gap analysis updated',
        description: 'AI depth estimates refreshed from your live database.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Skill gap analysis failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveRatings = async (domains: DomainRating[]) => {
    setIsSavingSettings(true);
    try {
      const res = await http.patch<LearningProfileRecord>(API_ROUTES.ADMIN_LEARNING_SETTINGS, {
        domains,
      });
      setWorkspace((prev) => (prev ? { ...prev, profile: res.data } : prev));
      toast({ title: 'Self-ratings saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Could not save ratings',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSaveMix = async (dailyMix: DailyTopicMix) => {
    setIsSavingSettings(true);
    try {
      const res = await http.patch<LearningProfileRecord>(API_ROUTES.ADMIN_LEARNING_SETTINGS, {
        dailyMix,
      });
      setWorkspace((prev) => (prev ? { ...prev, profile: res.data } : prev));
      toast({ title: 'Daily topic mix saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Could not save topic mix',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleGenerateTopics = async (mix: DailyTopicMix, force: boolean) => {
    setIsGeneratingTopics(true);
    try {
      await http.post(
        API_ROUTES.ADMIN_LEARNING_TOPICS,
        { mix, force },
        { timeoutMs: 60_000 },
      );
      await loadWorkspace();
      toast({
        title: "Today's personalized topics are ready",
        description: 'Grounded in your skills, projects, gaps, and target companies.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Topic generation failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsGeneratingTopics(false);
    }
  };

  const handleQuickStatusChange = async (topicId: string, status: LearningCoachStatus) => {
    // Optimistic update with rollback on failure
    const snapshot = workspace;
    setWorkspace((prev) => {
      if (!prev) return prev;
      const mapStatus = (list: LearningTopicRecord[]) =>
        list.map((t) => (t.id === topicId ? { ...t, status } : t));
      return {
        ...prev,
        todayTopics: mapStatus(prev.todayTopics),
        allTopics: mapStatus(prev.allTopics),
      };
    });

    try {
      await http.patch<LearningTopicRecord>(API_ROUTES.ADMIN_LEARNING_TOPIC_ITEM(topicId), {
        status,
      });
      await loadWorkspace();
      toast({
        title:
          status === 'done'
            ? 'Marked Done — spaced review scheduled (3/7/21d)'
            : `Updated status to "${status}"`,
        variant: 'success',
      });
    } catch (err) {
      setWorkspace(snapshot);
      toast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Rolled back.',
        variant: 'error',
      });
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    try {
      await http.delete(API_ROUTES.ADMIN_LEARNING_TOPIC_ITEM(topicId));
      await loadWorkspace();
      toast({ title: 'Topic deleted', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    }
  };

  const handleSubmitSystemDesign = async (payload: SystemDesignSubmitInput) => {
    setIsSubmittingDesign(true);
    try {
      const res = await http.post<SystemDesignAttemptRecord>(
        API_ROUTES.ADMIN_LEARNING_SYSTEM_DESIGN,
        payload,
        { timeoutMs: 75_000 },
      );
      setWorkspace((prev) => {
        if (!prev) return prev;
        const filtered = prev.systemDesignAttempts.filter(
          (a) => a.problemSlug !== res.data.problemSlug,
        );
        return { ...prev, systemDesignAttempts: [res.data, ...filtered] };
      });
      toast({
        title: payload.requestAiReview
          ? `System Design reviewed — ${res.data.review?.overallScore ?? 0}/100`
          : 'System Design draft saved',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'System Design submission failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSubmittingDesign(false);
    }
  };

  const handleSaveProgressSettings = async (patch: {
    weeklyGoal: number;
    weeklyDigestEnabled: boolean;
    digestEmail: string;
  }) => {
    setIsSavingSettings(true);
    try {
      const res = await http.patch<LearningProfileRecord>(
        API_ROUTES.ADMIN_LEARNING_SETTINGS,
        patch,
      );
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              profile: res.data,
              progress: { ...prev.progress, weeklyGoal: res.data.weeklyGoal },
            }
          : prev,
      );
      toast({ title: 'Goal & digest preferences saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Could not save preferences',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddDraftSkill = async (input: AddDraftSkillInput) => {
    setIsAddingSkill(true);
    try {
      const res = await http.post<{ skillName: string; categoryName: string }>(
        API_ROUTES.ADMIN_LEARNING_SKILLS_DRAFT,
        input,
      );
      toast({
        title: `Draft skill "${res.data.skillName}" created`,
        description: `Stored unpublished in "${res.data.categoryName}".`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Could not add draft skill',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsAddingSkill(false);
    }
  };

  const handleTriggerDigest = async (previewOnly: boolean, toEmail?: string) => {
    setIsSendingDigest(true);
    try {
      const res = await http.post<{
        sent: boolean;
        subject: string;
        htmlPreview: string;
        notice: string;
      }>(API_ROUTES.ADMIN_LEARNING_DIGEST, { previewOnly, toEmail });
      toast({
        title: res.data.sent ? 'Weekly digest email sent' : 'Digest preview ready',
        description: res.data.notice,
        variant: 'success',
      });
      return res.data;
    } catch (err) {
      toast({
        title: 'Digest action failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
      return null;
    } finally {
      setIsSendingDigest(false);
    }
  };

  if (isLoading) return <LearningWorkspaceSkeleton />;
  if (errorMessage || !workspace) {
    return (
      <ErrorState
        title="Could not load Learning Coach"
        description={errorMessage ?? 'Unexpected error loading data.'}
        onRetry={() => void loadWorkspace()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              Personal Learning Coach
            </h1>
            <Badge variant="accent">
              <Flame className="h-3 w-3" />
              {workspace.progress.streakDays}d Streak
            </Badge>
            <Badge variant="neutral">
              {workspace.progress.completedThisWeek}/{workspace.progress.weeklyGoal} This Week
            </Badge>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
            AI-powered daily engineering curriculum, 9-domain skill gap radar, Mermaid lessons with
            graded quizzes, spaced repetition (3/7/21d), and Staff-level system design drills.
          </p>
        </div>

        <Tabs
          layoutGroupId="learning-coach-tabs"
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as LearningTab)}
          tabs={[
            {
              id: 'daily',
              label: "Today's 5 Topics",
              icon: <BookOpen className="h-3.5 w-3.5" />,
              badge: workspace.todayTopics.length,
            },
            {
              id: 'radar',
              label: 'Skill Gap Radar',
              icon: <Radar className="h-3.5 w-3.5" />,
            },
            {
              id: 'system-design',
              label: 'System Design Track',
              icon: <Cpu className="h-3.5 w-3.5" />,
              badge: `${workspace.systemDesignAttempts.filter((a) => a.status === 'reviewed').length}/10`,
            },
            {
              id: 'progress',
              label: 'Progress & Digest',
              icon: <Activity className="h-3.5 w-3.5" />,
            },
          ]}
        />
      </div>

      {activeTab === 'daily' && (
        <DailyTopicsPanel
          todayDateKey={workspace.todayDateKey}
          todayTopics={workspace.todayTopics}
          dueReviewTopics={workspace.dueReviewTopics}
          allTopics={workspace.allTopics}
          dailyMix={workspace.profile.dailyMix}
          isGenerating={isGeneratingTopics}
          isSavingMix={isSavingSettings}
          onSaveMix={(mix) => void handleSaveMix(mix)}
          onGenerateTopics={(mix, force) => void handleGenerateTopics(mix, force)}
          onQuickStatusChange={(id, status) => void handleQuickStatusChange(id, status)}
          onDeleteTopic={handleDeleteTopic}
        />
      )}

      {activeTab === 'radar' && (
        <SkillGapRadar
          profile={workspace.profile}
          isAnalyzing={isAnalyzing}
          isSavingRatings={isSavingSettings}
          onRunAnalysis={() => void handleRunGapAnalysis()}
          onSaveRatings={(domains) => void handleSaveRatings(domains)}
        />
      )}

      {activeTab === 'system-design' && (
        <SystemDesignTrack
          attempts={workspace.systemDesignAttempts}
          isSubmitting={isSubmittingDesign}
          onSubmitAttempt={handleSubmitSystemDesign}
        />
      )}

      {activeTab === 'progress' && (
        <ProgressDashboard
          profile={workspace.profile}
          progress={workspace.progress}
          isSavingSettings={isSavingSettings}
          isAddingSkill={isAddingSkill}
          isSendingDigest={isSendingDigest}
          onSaveProgressSettings={(patch) => void handleSaveProgressSettings(patch)}
          onAddDraftSkill={handleAddDraftSkill}
          onTriggerDigest={handleTriggerDigest}
        />
      )}
    </div>
  );
}
