'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  HelpCircle,
  Layers,
  MessageSquare,
  PlusCircle,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  EXPLAIN_STYLES,
  EXPLAIN_STYLE_META,
  LEARNING_COACH_STATUSES,
  LEARNING_TOPIC_CATEGORY_LABELS,
  type ExplainStyle,
  type LearningCoachStatus,
} from '@/constants/learning';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { LearningTopicRecord } from '@/types/learning';
import { LearningTopicDetailSkeleton } from './learning-skeleton';
import { MermaidDiagram } from './mermaid-diagram';

export interface TopicLessonViewProps {
  topicId: string;
}

export function TopicLessonView({ topicId }: TopicLessonViewProps) {
  const { toast } = useToast();
  const [topic, setTopic] = useState<LearningTopicRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isGeneratingLesson, setIsGeneratingLesson] = useState(false);
  const [activeExplainStyle, setActiveExplainStyle] = useState<ExplainStyle | null>(null);
  const [loadingExplainStyle, setLoadingExplainStyle] = useState<ExplainStyle | null>(null);

  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [gradingQuestionId, setGradingQuestionId] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);

  const [notes, setNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isAddingDraftSkill, setIsAddingDraftSkill] = useState(false);

  const fetchTopic = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await http.get<LearningTopicRecord>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_ITEM(topicId),
      );
      setTopic(res.data);
      setNotes(res.data.notes || '');
      const initialAnswers: Record<string, string> = {};
      for (const q of res.data.questions) {
        if (q.userAnswer) initialAnswers[q.id] = q.userAnswer;
      }
      setDraftAnswers(initialAnswers);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load learning topic.');
    } finally {
      setIsLoading(false);
    }
  }, [topicId]);

  useEffect(() => {
    void fetchTopic();
  }, [fetchTopic]);

  const handleGenerateLesson = async (force: boolean) => {
    setIsGeneratingLesson(true);
    try {
      const res = await http.post<LearningTopicRecord>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_LESSON(topicId),
        { force },
        { timeoutMs: 75_000 },
      );
      setTopic(res.data);
      toast({
        title: 'Lesson & 8 practice questions generated',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Lesson generation failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setIsGeneratingLesson(false);
    }
  };

  const handleExplainStyle = async (style: ExplainStyle) => {
    setActiveExplainStyle(style);
    if (topic?.explainVariants?.[style]) return;
    setLoadingExplainStyle(style);
    try {
      const res = await http.post<{
        topic: LearningTopicRecord;
        style: ExplainStyle;
        explanation: string;
      }>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_EXPLAIN(topicId),
        { style, force: false },
        { timeoutMs: 60_000 },
      );
      setTopic(res.data.topic);
    } catch (err) {
      toast({
        title: 'Could not generate alternate explanation',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    } finally {
      setLoadingExplainStyle(null);
    }
  };

  const handleGradeQuestion = async (questionId: string) => {
    const answer = (draftAnswers[questionId] ?? '').trim();
    if (!answer) {
      toast({ title: 'Enter or select an answer first', variant: 'error' });
      return;
    }

    setGradingQuestionId(questionId);
    try {
      const res = await http.post<{ topic: LearningTopicRecord }>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_GRADE(topicId),
        { questionId, answer },
        { timeoutMs: 60_000 },
      );
      setTopic(res.data.topic);
      toast({ title: 'Answer graded & score saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Grading failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setGradingQuestionId(null);
    }
  };

  const handleAskFollowUp = async () => {
    if (chatInput.trim().length < 2) return;
    setIsSendingChat(true);
    try {
      const res = await http.post<{ topic: LearningTopicRecord }>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_CHAT(topicId),
        { message: chatInput.trim() },
        { timeoutMs: 60_000 },
      );
      setTopic(res.data.topic);
      setChatInput('');
    } catch (err) {
      toast({
        title: 'Follow-up failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleStatusChange = async (nextStatus: LearningCoachStatus) => {
    setIsUpdatingStatus(true);
    try {
      const res = await http.patch<LearningTopicRecord>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_ITEM(topicId),
        { status: nextStatus },
      );
      setTopic(res.data);
      toast({
        title:
          nextStatus === 'done'
            ? 'Topic marked Done — next spaced review scheduled!'
            : `Status updated to "${nextStatus}"`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    setIsSavingNotes(true);
    try {
      const res = await http.patch<LearningTopicRecord>(
        API_ROUTES.ADMIN_LEARNING_TOPIC_ITEM(topicId),
        { notes },
      );
      setTopic(res.data);
      toast({ title: 'Personal notes saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Could not save notes',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleAddSkillDraft = async () => {
    if (!topic) return;
    setIsAddingDraftSkill(true);
    try {
      const skillName = topic.title.split(':')[0].slice(0, 60).trim();
      const res = await http.post<{ skillName: string; categoryName: string }>(
        API_ROUTES.ADMIN_LEARNING_SKILLS_DRAFT,
        {
          skillName,
          categoryName: `${topic.domain} (Draft)`,
          level: Math.max(60, Math.min(90, topic.quizScore ?? 72)),
          topicId: topic.id,
        },
      );
      toast({
        title: `Added "${res.data.skillName}" as a Draft skill`,
        description: `Saved unpublished under "${res.data.categoryName}". Review in Skills CMS before publishing.`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Could not create draft skill',
        description: err instanceof Error ? err.message : 'Please retry.',
        variant: 'error',
      });
    } finally {
      setIsAddingDraftSkill(false);
    }
  };

  if (isLoading) return <LearningTopicDetailSkeleton />;
  if (errorMessage || !topic) {
    return (
      <ErrorState
        title="Could not open learning topic"
        description={errorMessage ?? 'Topic not found.'}
        onRetry={() => void fetchTopic()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href={ADMIN_ROUTES.LEARNING}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-solid)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Learning Coach
          </Link>

          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {topic.title}
          </h1>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="accent">{LEARNING_TOPIC_CATEGORY_LABELS[topic.category]}</Badge>
            <Badge variant="neutral">{topic.domain}</Badge>
            <Badge variant="neutral">{topic.difficulty}</Badge>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" />
              {topic.estimatedMinutes} min
            </span>
            {topic.quizScore !== null && (
              <Badge variant={topic.quizScore >= 75 ? 'success' : 'warning'}>
                Quiz Score: {topic.quizScore}%
              </Badge>
            )}
            {topic.nextReviewAt && (
              <Badge variant="neutral">
                Next Review: {new Date(topic.nextReviewAt).toLocaleDateString()}
              </Badge>
            )}
          </div>

          <p className="max-w-3xl text-xs leading-relaxed text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Why this matters for you: </strong>
            {topic.why}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Topic status"
            value={topic.status}
            disabled={isUpdatingStatus}
            onChange={(e) => void handleStatusChange(e.target.value as LearningCoachStatus)}
            options={LEARNING_COACH_STATUSES.map((s) => ({
              value: s,
              label: `Status: ${s}`,
            }))}
          />
          <Button
            variant="secondary"
            size="sm"
            isLoading={isAddingDraftSkill}
            leftIcon={<PlusCircle className="h-3.5 w-3.5" />}
            onClick={() => void handleAddSkillDraft()}
          >
            Add Skill (Draft)
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isGeneratingLesson}
            leftIcon={
              topic.lesson ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />
            }
            onClick={() => void handleGenerateLesson(Boolean(topic.lesson))}
          >
            {topic.lesson ? 'Regenerate Lesson' : 'Generate AI Lesson'}
          </Button>
        </div>
      </div>

      {!topic.lesson ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Ready to teach you this topic"
          description="Generate a structured deep-dive lesson with Mermaid diagram, code example, application to your own portfolio projects, interview angle, official docs, and 8 graded practice questions."
          action={
            <Button
              variant="primary"
              isLoading={isGeneratingLesson}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => void handleGenerateLesson(false)}
            >
              Generate Complete Lesson Now
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-8">
            <Card className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                  1. Concept in Simple Words
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                  {topic.lesson.conceptSimple}
                </p>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                  2. Why It Matters
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {topic.lesson.whyItMatters}
                </p>
              </div>

              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                  3. How It Works Under the Hood
                </h2>
                <div className="prose prose-invert max-w-none text-sm leading-relaxed text-[var(--text-secondary)]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                    {topic.lesson.howItWorks}
                  </ReactMarkdown>
                </div>
                {topic.lesson.mermaidDiagram && (
                  <MermaidDiagram chart={topic.lesson.mermaidDiagram} />
                )}
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[var(--accent-solid)]" />
                  <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                    4. Code Example — {topic.lesson.codeExample.title}
                  </h2>
                  <Badge variant="neutral">{topic.lesson.codeExample.language}</Badge>
                </div>
                <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs leading-relaxed text-[var(--text-primary)]">
                  <code>{topic.lesson.codeExample.code}</code>
                </pre>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {topic.lesson.codeExample.explanation}
                </p>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                  5. Real-World Use at Scale
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {topic.lesson.realWorldAtScale}
                </p>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h2 className="text-sm font-semibold text-[var(--status-warning)]">
                  6. Common Mistakes &amp; Pitfalls
                </h2>
                <ul className="mt-1.5 space-y-1.5 text-sm text-[var(--text-secondary)]">
                  {topic.lesson.commonMistakes.map((mistake, idx) => (
                    <li key={idx}>• {mistake}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Layers className="h-4 w-4 text-[var(--accent-solid)]" />
                  <span>
                    7. Apply This in Your Project: {topic.lesson.applyInMyProject.projectName}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {topic.lesson.applyInMyProject.suggestion}
                </p>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h2 className="text-sm font-semibold text-[var(--accent-solid)]">
                  8. Senior / Staff Interview Angle
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {topic.lesson.interviewAngle}
                </p>
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Explain Differently
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Switch mental models until the intuition clicks completely.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EXPLAIN_STYLES.map((st) => (
                    <Button
                      key={st}
                      variant={activeExplainStyle === st ? 'primary' : 'secondary'}
                      size="sm"
                      isLoading={loadingExplainStyle === st}
                      onClick={() => void handleExplainStyle(st)}
                    >
                      {EXPLAIN_STYLE_META[st].label}
                    </Button>
                  ))}
                </div>
              </div>

              {activeExplainStyle && topic.explainVariants?.[activeExplainStyle] && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4 text-sm leading-relaxed text-[var(--text-secondary)] space-y-2">
                  <Badge variant="accent">
                    {EXPLAIN_STYLE_META[activeExplainStyle].label} Explanation
                  </Badge>
                  <div className="prose prose-invert max-w-none text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                      {topic.explainVariants[activeExplainStyle]}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[var(--accent-solid)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Practice &amp; AI Grading ({topic.questions.length} Questions)
                  </h2>
                </div>
                {topic.quizScore !== null && (
                  <Badge variant={topic.quizScore >= 75 ? 'success' : 'warning'}>
                    Average Score: {topic.quizScore}%
                  </Badge>
                )}
              </div>

              <div className="space-y-4">
                {topic.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">Q{idx + 1}</Badge>
                        <Badge variant="accent">
                          {q.type === 'mcq'
                            ? 'Conceptual MCQ'
                            : q.type === 'short_answer'
                              ? 'Short Answer'
                              : 'Scenario / System Design'}
                        </Badge>
                      </div>
                      {q.score !== null && (
                        <Badge variant={q.score >= 75 ? 'success' : 'warning'}>
                          Score: {q.score}/100
                        </Badge>
                      )}
                    </div>

                    <p className="text-sm font-medium text-[var(--text-primary)]">{q.prompt}</p>

                    {q.type === 'mcq' && q.options.length > 0 ? (
                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const chosen = draftAnswers[q.id] === String(optIdx);
                          return (
                            <label
                              key={optIdx}
                              className={cn(
                                'flex items-start gap-2.5 rounded-[var(--radius-sm)] border px-3 py-2 text-xs cursor-pointer transition-colors',
                                chosen
                                  ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                              )}
                            >
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                checked={chosen}
                                onChange={() =>
                                  setDraftAnswers((prev) => ({ ...prev, [q.id]: String(optIdx) }))
                                }
                                className="mt-0.5 accent-[var(--accent-solid)]"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <Textarea
                        rows={q.type === 'scenario' ? 4 : 3}
                        aria-label={`Answer for question ${idx + 1}`}
                        value={draftAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Write your engineering explanation, trade-offs, or design approach..."
                      />
                    )}

                    <div className="flex justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        isLoading={gradingQuestionId === q.id}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => void handleGradeQuestion(q.id)}
                      >
                        {q.gradedAt ? 'Re-Grade Answer' : 'Grade Answer'}
                      </Button>
                    </div>

                    {q.gradedAt && (
                      <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                        <p className="text-[var(--text-secondary)]">
                          <strong className="text-[var(--accent-solid)]">AI Feedback: </strong>
                          {q.feedback}
                        </p>
                        <p className="border-t border-[var(--border-subtle)] pt-2 text-[var(--text-muted)]">
                          <strong className="text-[var(--text-primary)]">Model Answer: </strong>
                          {q.modelAnswer}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-5 xl:col-span-4">
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Ask a Follow-Up
                </h2>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Scoped to &ldquo;{topic.title}&rdquo;. Ask about edge cases, trade-offs, or how to
                debug it in production.
              </p>

              <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                {topic.followUpChat.length === 0 ? (
                  <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)]">
                    No follow-up questions yet. Ask anything specific to this topic below.
                  </p>
                ) : (
                  topic.followUpChat.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        'rounded-[var(--radius-sm)] p-3 text-xs leading-relaxed',
                        msg.role === 'user'
                          ? 'ml-6 border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'mr-2 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                      )}
                    >
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {msg.role === 'user' ? 'You' : 'Coach'}
                      </p>
                      <div className="prose prose-invert max-w-none text-xs">
                        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleAskFollowUp();
                    }
                  }}
                  placeholder="Ask a follow-up question..."
                  aria-label="Follow-up question"
                />
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isSendingChat}
                  aria-label="Send follow-up question"
                  onClick={() => void handleAskFollowUp()}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Curated Resources
                </h2>
                <Badge variant="warning">
                  <ShieldAlert className="h-3 w-3" />
                  Verify links
                </Badge>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Prefer official documentation by name. AI-suggested URLs are explicitly flagged for
                manual verification.
              </p>
              <div className="space-y-2">
                {topic.resources.map((res, idx) => (
                  <div
                    key={idx}
                    className="space-y-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-[var(--text-primary)]">{res.title}</span>
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        Verify link
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {res.sourceName} · {res.resourceType}
                    </p>
                    {res.note && (
                      <p className="text-[11px] text-[var(--text-secondary)]">{res.note}</p>
                    )}
                    {res.url && /^https?:\/\//i.test(res.url) && (
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 break-all text-[11px] text-[var(--accent-solid)] hover:underline"
                      >
                        {res.url}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Personal Notes
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isSavingNotes}
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                  onClick={() => void handleSaveNotes()}
                >
                  Save Notes
                </Button>
              </div>
              <FormField label="Personal Notes" htmlFor="topic-notes">
                <Textarea
                  id="topic-notes"
                  rows={6}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Jot down takeaways, key numbers, or follow-up implementation tasks..."
                />
              </FormField>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
