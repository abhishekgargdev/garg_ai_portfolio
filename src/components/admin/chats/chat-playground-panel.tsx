'use client';

import { useState, type FormEvent } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Badge, Button, Card, Input, Switch, useToast } from '@/components/ui';
import { ChatRichBlocks } from '@/components/public/chatbot/chat-rich-blocks';
import type { AdminChatPlaygroundResponse } from '@/types/chatbot';

export function ChatPlaygroundPanel() {
  const { toast } = useToast();
  const [question, setQuestion] = useState('');
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<AdminChatPlaygroundResponse | null>(null);

  const handleRun = async (ev: FormEvent) => {
    ev.preventDefault();
    if (question.trim().length < 2) {
      toast({ title: 'Enter a test question first.', variant: 'error' });
      return;
    }

    setIsRunning(true);
    try {
      const res = await apiClient.post<AdminChatPlaygroundResponse>(
        API_ROUTES.ADMIN_CHATS_PLAYGROUND,
        {
          question: question.trim(),
          includeDrafts,
        },
      );
      setResult(res.data);
    } catch (err) {
      toast({
        title: 'Playground test failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Chatbot Playground
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Test retrieval, tools, and answers without saving a visitor transcript.
            </p>
          </div>
        </div>

        <Switch
          checked={includeDrafts}
          onChange={setIncludeDrafts}
          label="Test with draft data"
          description="Includes unpublished sections & FAQs"
        />
      </div>

      <form onSubmit={(e) => void handleRun(e)} className="flex flex-col gap-2.5 sm:flex-row">
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={isRunning}
          placeholder="Ask the bot anything (e.g., What AI projects has Abhishek built?)"
          aria-label="Playground test question"
        />
        <Button
          type="submit"
          variant="primary"
          isLoading={isRunning}
          leftIcon={<Play className="h-4 w-4" />}
          className="shrink-0"
        >
          Ask bot
        </Button>
      </form>

      {result ? (
        <div className="mt-5 space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <Badge variant={result.unanswered ? 'warning' : 'success'}>
              {result.unanswered ? 'Unanswered / Gap' : 'Grounded Answer'}
            </Badge>
            {result.includeDrafts ? <Badge variant="accent">Draft data enabled</Badge> : null}
            {result.provider ? <Badge variant="neutral">{result.provider}</Badge> : null}
            {result.model ? <span className="text-[var(--text-muted)]">{result.model}</span> : null}
            <span className="text-[var(--text-muted)]">{result.latencyMs}ms</span>
            {result.tokensIn || result.tokensOut ? (
              <span className="text-[var(--text-muted)]">
                {result.tokensIn ?? 0} in / {result.tokensOut ?? 0} out tokens
              </span>
            ) : null}
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
              {result.answer}
            </p>
            {result.blocks.length > 0 ? (
              <div className="mt-3">
                <ChatRichBlocks
                  blocks={result.blocks}
                  disabled
                  onButtonEvent={async () => undefined}
                  onSendPrompt={async () => undefined}
                  onResumeClicked={() => undefined}
                />
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Retrieved Records ({result.sourcesUsed.length})
              </div>
              {result.sourcesUsed.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--text-muted)]">No matching records retrieved.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
                  {result.sourcesUsed.map((s) => (
                    <li key={`${s.section}-${s.id}`} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        <strong className="text-[var(--accent-solid)]">[{s.section}]</strong> {s.title}
                      </span>
                      {typeof s.score === 'number' ? (
                        <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                          score {s.score}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Tool Calls ({result.toolCalls.length})
              </div>
              {result.toolCalls.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--text-muted)]">No tool calls triggered.</p>
              ) : (
                <ul className="mt-2 space-y-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  {result.toolCalls.map((tc) => (
                    <li key={tc.id}>
                      {tc.name}({JSON.stringify(tc.args)}) → {tc.ok ? 'ok' : 'refused'}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
