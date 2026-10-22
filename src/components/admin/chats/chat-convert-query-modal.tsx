'use client';

import { useState } from 'react';
import { CONTACT_SUBJECTS, type ContactSubjectValue } from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { Button, FormField, Input, Modal, Select, Textarea, useToast } from '@/components/ui';

export interface ChatConvertQueryModalProps {
  open: boolean;
  onClose: () => void;
  conversationId: string;
  defaultMessage: string;
  onConverted: (queryId: string) => void;
}

export function ChatConvertQueryModal({
  open,
  onClose,
  conversationId,
  defaultMessage,
  onConverted,
}: ChatConvertQueryModalProps) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState<ContactSubjectValue>('Other');
  const [message, setMessage] = useState(defaultMessage);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (name.trim().length < 2 || !email.includes('@') || message.trim().length < 10) {
      toast({
        title: 'Please provide name, valid email, and a message (min 10 chars).',
        variant: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient.post<{ queryId: string }>(
        API_ROUTES.ADMIN_CHAT_CONVERT_QUERY(conversationId),
        {
          name: name.trim(),
          email: email.trim(),
          subject,
          message: message.trim(),
        },
      );
      toast({ title: 'Converted conversation to Query', variant: 'success' });
      onConverted(res.data.queryId);
      onClose();
    } catch (err) {
      toast({
        title: 'Conversion failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Convert Conversation to Query"
      description="Creates a tracked inquiry in Admin → Queries and links this chat transcript."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            onClick={() => void handleSubmit()}
          >
            Create Linked Query
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormField label="Visitor Name" required>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isSubmitting}
            placeholder="Visitor full name"
          />
        </FormField>
        <FormField label="Visitor Email" required>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isSubmitting}
            placeholder="visitor@company.com"
          />
        </FormField>
        <FormField label="Subject" required>
          <Select
            value={subject}
            onChange={(e) => setSubject(e.target.value as ContactSubjectValue)}
            disabled={isSubmitting}
            options={CONTACT_SUBJECTS.map((s) => ({ value: s, label: s }))}
          />
        </FormField>
        <FormField label="Summary / Inquiry Message" required>
          <Textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={isSubmitting}
          />
        </FormField>
      </div>
    </Modal>
  );
}
