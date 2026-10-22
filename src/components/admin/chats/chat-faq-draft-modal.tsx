'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import {
  Button,
  FormField,
  Input,
  Modal,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';

export interface ChatFaqDraftModalProps {
  open: boolean;
  onClose: () => void;
  initialQuestion: string;
  wrongAnswer?: string;
  onSaved?: () => void;
}

export function ChatFaqDraftModal({
  open,
  onClose,
  initialQuestion,
  wrongAnswer,
  onSaved,
}: ChatFaqDraftModalProps) {
  const { toast } = useToast();
  const [question, setQuestion] = useState(initialQuestion);
  const [answer, setAnswer] = useState('');
  const [tags, setTags] = useState<string[]>(['faq']);
  const [isDrafting, setIsDrafting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuestion(initialQuestion);
    setAnswer('');
    setTags(['faq']);

    let cancelled = false;
    const runDraft = async () => {
      if (!initialQuestion.trim()) return;
      setIsDrafting(true);
      try {
        const res = await apiClient.post<{ question: string; answer: string; tags: string[] }>(
          API_ROUTES.ADMIN_CHATS_IMPROVEMENTS,
          {
            mode: 'draft_faq',
            question: initialQuestion,
            ...(wrongAnswer ? { wrongAnswer } : {}),
          },
        );
        if (!cancelled && res.data) {
          setQuestion(res.data.question || initialQuestion);
          setAnswer(res.data.answer || '');
          setTags(res.data.tags?.length ? res.data.tags : ['faq']);
        }
      } catch {
        if (!cancelled) {
          setAnswer('');
        }
      } finally {
        if (!cancelled) setIsDrafting(false);
      }
    };

    void runDraft();
    return () => {
      cancelled = true;
    };
  }, [open, initialQuestion, wrongAnswer]);

  const handleSave = async () => {
    if (question.trim().length < 3 || answer.trim().length < 3) {
      toast({ title: 'Enter both a question and answer (min 3 chars).', variant: 'error' });
      return;
    }

    setIsSaving(true);
    try {
      await apiClient.post('/api/admin/chatbot-knowledge', {
        question: question.trim(),
        answer: answer.trim(),
        tags,
        active: true,
        visibility: 'public',
        status: 'published',
        visible: true,
      });
      toast({ title: 'Added to Chatbot Knowledge Base', variant: 'success' });
      onSaved?.();
      onClose();
    } catch (err) {
      toast({
        title: 'Unable to save FAQ entry',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Add to Chatbot Knowledge Base"
      description="AI drafted a grounded FAQ entry below. Review, edit any TODO-VERIFY details, and publish."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSaving}
            disabled={isDrafting}
            onClick={() => void handleSave()}
          >
            Publish FAQ Answer
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {isDrafting ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-solid)]">
            <Sparkles className="h-4 w-4 animate-pulse" aria-hidden="true" />
            <span>Drafting suggested FAQ wording from portfolio records...</span>
          </div>
        ) : null}

        <FormField label="Visitor Question" required>
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={isSaving}
            placeholder="e.g., What is Abhishek's notice period?"
          />
        </FormField>

        <FormField label="Verified Answer" required>
          <Textarea
            rows={5}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={isSaving}
            placeholder="Write a clear, factual answer the chatbot should use..."
          />
        </FormField>

        <FormField label="Tags">
          <TagInput
            value={tags}
            onChange={setTags}
            disabled={isSaving}
            suggestions={['faq', 'hiring', 'projects', 'skills', 'availability']}
          />
        </FormField>
      </div>
    </Modal>
  );
}
