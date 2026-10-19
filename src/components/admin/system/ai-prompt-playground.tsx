'use client';

import { useEffect, useState } from 'react';
import { History, Play, RotateCcw, Save, Sparkles } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { AI_TASKS, type AiTaskType } from '@/constants/ai';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type { PromptTemplateDto } from '@/types/system';

interface AiPromptPlaygroundProps {
  prompts: PromptTemplateDto[];
  onRefresh: () => void;
}

interface PlaygroundResult {
  output: string;
  provider: string;
  keyIndex: number;
  modelName: string;
  latencyMs: number;
  tokens: number;
}

export function AiPromptPlayground({ prompts, onRefresh }: AiPromptPlaygroundProps) {
  const { toast } = useToast();
  const [selectedTask, setSelectedTask] = useState<AiTaskType>('content-suggest');
  const activePrompt = prompts.find((p) => p.task === selectedTask) ?? prompts[0];

  const [systemText, setSystemText] = useState(activePrompt?.systemPrompt ?? '');
  const [note, setNote] = useState('');
  const [savingPrompt, setSavingPrompt] = useState(false);
  const [revertingVersion, setRevertingVersion] = useState<number | null>(null);

  const [testInput, setTestInput] = useState(
    'Rewrite this bullet for a Senior AI Full-Stack portfolio: Built an automated Gmail cleanup engine with Next.js and Redis.',
  );
  const [runningTest, setRunningTest] = useState(false);
  const [result, setResult] = useState<PlaygroundResult | null>(null);

  const activeSystemPrompt = activePrompt?.systemPrompt;
  const activeVersion = activePrompt?.currentVersion;

  useEffect(() => {
    if (typeof activeSystemPrompt === 'string') {
      setSystemText(activeSystemPrompt);
    }
  }, [selectedTask, activeVersion, activeSystemPrompt]);

  async function handleSavePrompt() {
    setSavingPrompt(true);
    try {
      await http.put(API_ROUTES.ADMIN_AI_PROMPTS, {
        task: selectedTask,
        systemPrompt: systemText,
        note: note.trim() || 'Updated via Prompt Library',
      });
      setNote('');
      toast({
        variant: 'success',
        title: 'Prompt version saved',
        description: `Saved new version for "${selectedTask}".`,
      });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not save prompt',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSavingPrompt(false);
    }
  }

  async function handleRevert(version: number) {
    setRevertingVersion(version);
    try {
      await http.post(API_ROUTES.ADMIN_AI_PROMPTS, { task: selectedTask, version });
      toast({
        variant: 'success',
        title: `Reverted to v${version}`,
        description: `Restored prompt version v${version} as the latest active revision.`,
      });
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Revert failed',
        description: err instanceof Error ? err.message : 'Unable to revert prompt.',
      });
    } finally {
      setRevertingVersion(null);
    }
  }

  async function handleRunPlayground() {
    if (!testInput.trim()) return;
    setRunningTest(true);
    setResult(null);
    try {
      const res = await http.post<PlaygroundResult>(API_ROUTES.ADMIN_AI_PLAYGROUND, {
        task: selectedTask,
        prompt: testInput,
        systemOverride: systemText,
      });
      if (res.data) {
        setResult(res.data);
      }
      onRefresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Playground run failed',
        description: err instanceof Error ? err.message : 'AI provider call failed.',
      });
    } finally {
      setRunningTest(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Prompt Library &amp; Version History
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Edit system prompts per AI task. Every save snapshots a revertible version.
            </p>
          </div>
          <div className="w-48">
            <Select
              aria-label="Select AI task"
              value={selectedTask}
              onChange={(e) => setSelectedTask(e.target.value as AiTaskType)}
              options={AI_TASKS.map((task) => ({ label: task, value: task }))}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">System Prompt</span>
            {activePrompt && <Badge variant="accent">v{activePrompt.currentVersion}</Badge>}
          </div>
          <Textarea
            rows={7}
            value={systemText}
            onChange={(e) => setSystemText(e.target.value)}
            disabled={savingPrompt}
            placeholder="System instructions sent to the model for this task..."
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={savingPrompt}
            placeholder="Change note (e.g., tighter JSON rules)"
          />
          <Button
            onClick={handleSavePrompt}
            isLoading={savingPrompt}
            disabled={systemText.trim().length < 10}
            className="shrink-0"
          >
            <Save className="h-4 w-4" /> Save Prompt
          </Button>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <History className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
            Version History ({activePrompt?.versions.length ?? 0})
          </div>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {(activePrompt?.versions ?? [])
              .slice()
              .reverse()
              .map((v) => (
                <div
                  key={v.version}
                  className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={v.version === activePrompt?.currentVersion ? 'accent' : 'neutral'}>
                        v{v.version}
                      </Badge>
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {v.note}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] text-[var(--text-muted)]">
                      {v.systemPrompt}
                    </p>
                  </div>
                  {v.version !== activePrompt?.currentVersion && (
                    <Button
                      size="xs"
                      variant="ghost"
                      isLoading={revertingVersion === v.version}
                      onClick={() => handleRevert(v.version)}
                    >
                      <RotateCcw className="h-3 w-3" /> Revert
                    </Button>
                  )}
                </div>
              ))}
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-solid)]" />
              Live Test Playground
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Tests the active task routing chain with your current system prompt draft.
            </p>
          </div>
          <Badge variant="neutral">{selectedTask}</Badge>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">User Prompt Input</label>
          <Textarea
            rows={5}
            value={testInput}
            onChange={(e) => setTestInput(e.target.value)}
            disabled={runningTest}
            placeholder="Enter a test prompt..."
          />
        </div>

        <Button
          onClick={handleRunPlayground}
          isLoading={runningTest}
          disabled={!testInput.trim()}
          className="w-full sm:w-auto"
        >
          <Play className="h-4 w-4" /> Run Playground Test
        </Button>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">Model Output</span>
            {result && (
              <div className="flex flex-wrap items-center gap-1.5 tabular-numerals">
                <Badge variant="accent">
                  {result.provider} #{result.keyIndex + 1}
                </Badge>
                <Badge variant="neutral">{result.modelName}</Badge>
                <Badge variant="success">{result.latencyMs}ms</Badge>
                <Badge variant="neutral">{result.tokens} tokens</Badge>
              </div>
            )}
          </div>
          <div className="min-h-44 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
            {result ? result.output : 'Run a test prompt to inspect live output, provider fallback, latency, and token count.'}
          </div>
        </div>
      </Card>
    </div>
  );
}
