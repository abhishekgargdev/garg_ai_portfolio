'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  TARGET_COMPANY_STATUSES,
  TARGET_PRIORITIES,
  type TargetCompanyStatus,
  type TargetPriority,
} from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  FormField,
  Input,
  Modal,
  Select,
  TagInput,
  Textarea,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import type { TargetContactRecord, TargetRecord } from '@/types/linkedin';

export interface TargetFormModalProps {
  open: boolean;
  initialTarget: TargetRecord | null;
  onClose: () => void;
  onSaved: (saved: TargetRecord) => void;
}

interface ContactDraft {
  id: string;
  name: string;
  role: string;
  linkedinUrl: string;
  note: string;
}

export function TargetFormModal({
  open,
  initialTarget,
  onClose,
  onSaved,
}: TargetFormModalProps) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  const [company, setCompany] = useState('');
  const [website, setWebsite] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [careersUrl, setCareersUrl] = useState('');
  const [priority, setPriority] = useState<TargetPriority>('high');
  const [status, setStatus] = useState<TargetCompanyStatus>('watching');
  const [rolesOfInterest, setRolesOfInterest] = useState<string[]>([]);
  const [techStack, setTechStack] = useState<string[]>([]);
  const [rssFeeds, setRssFeeds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [contacts, setContacts] = useState<ContactDraft[]>([]);

  useEffect(() => {
    if (!open) return;
    if (initialTarget) {
      setCompany(initialTarget.company);
      setWebsite(initialTarget.website);
      setLinkedinUrl(initialTarget.linkedinUrl);
      setCareersUrl(initialTarget.careersUrl);
      setPriority(initialTarget.priority);
      setStatus(initialTarget.status);
      setRolesOfInterest(initialTarget.rolesOfInterest);
      setTechStack(initialTarget.techStack);
      setRssFeeds(initialTarget.rssFeeds);
      setNotes(initialTarget.notes);
      setContacts(initialTarget.contacts);
    } else {
      setCompany('');
      setWebsite('');
      setLinkedinUrl('');
      setCareersUrl('');
      setPriority('high');
      setStatus('watching');
      setRolesOfInterest(['Senior AI Engineer', 'Senior Full Stack Engineer']);
      setTechStack(['TypeScript', 'Next.js', 'Python']);
      setRssFeeds([]);
      setNotes('');
      setContacts([]);
    }
  }, [open, initialTarget]);

  const addContactRow = () => {
    setContacts((prev) => [
      ...prev,
      { id: `ct-${Date.now()}`, name: '', role: '', linkedinUrl: '', note: '' },
    ]);
  };

  const updateContact = (idx: number, field: keyof ContactDraft, value: string) => {
    setContacts((prev) => prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c)));
  };

  const removeContact = (idx: number) => {
    setContacts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!company.trim()) {
      toast.error('Company name is required.');
      return;
    }
    setSaving(true);
    try {
      const cleanedContacts: TargetContactRecord[] = contacts
        .filter((c) => c.name.trim().length > 0)
        .map((c) => ({
          id: c.id,
          name: c.name.trim(),
          role: c.role.trim(),
          linkedinUrl: c.linkedinUrl.trim(),
          note: c.note.trim(),
        }));

      const payload = {
        company: company.trim(),
        website: website.trim(),
        linkedinUrl: linkedinUrl.trim(),
        careersUrl: careersUrl.trim(),
        priority,
        status,
        rolesOfInterest,
        techStack,
        rssFeeds,
        notes,
        contacts: cleanedContacts,
      };

      const res = initialTarget
        ? await http.patch<TargetRecord>(API_ROUTES.ADMIN_TARGET_ITEM(initialTarget.id), payload)
        : await http.post<TargetRecord>(API_ROUTES.ADMIN_TARGETS, payload);

      toast.success(
        initialTarget ? `Updated ${res.data.company}` : `Added ${res.data.company} to targets`,
      );
      onSaved(res.data);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save target company');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTarget ? `Edit ${initialTarget.company}` : 'Add Target Company'}
      description="Track engineering blogs, roles of interest, stack overlap, and key LinkedIn contacts."
      size="xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" isLoading={saving} onClick={handleSubmit}>
            {initialTarget ? 'Save Changes' : 'Create Target'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Company Name" htmlFor="tgt-company" required>
            <Input
              id="tgt-company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g., Stripe, Vercel, Razorpay"
            />
          </FormField>
          <FormField label="Priority" htmlFor="tgt-priority">
            <Select
              id="tgt-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TargetPriority)}
            >
              {TARGET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Pipeline Status" htmlFor="tgt-status">
            <Select
              id="tgt-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TargetCompanyStatus)}
            >
              {TARGET_COMPANY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Website (HTTPS)" htmlFor="tgt-website">
            <Input
              id="tgt-website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://company.com"
            />
          </FormField>
          <FormField label="LinkedIn Company URL" htmlFor="tgt-linkedin">
            <Input
              id="tgt-linkedin"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/company/..."
            />
          </FormField>
          <FormField label="Careers URL" htmlFor="tgt-careers">
            <Input
              id="tgt-careers"
              value={careersUrl}
              onChange={(e) => setCareersUrl(e.target.value)}
              placeholder="https://company.com/careers"
            />
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Roles of Interest">
            <TagInput
              value={rolesOfInterest}
              onChange={setRolesOfInterest}
              placeholder="Add role and press Enter"
              suggestions={['Senior AI Engineer', 'Staff Full Stack Engineer', 'Applied AI Lead']}
            />
          </FormField>
          <FormField label="Tech Stack">
            <TagInput
              value={techStack}
              onChange={setTechStack}
              placeholder="Add tech and press Enter"
              suggestions={['TypeScript', 'Next.js', 'Node.js', 'Python', 'LLMs', 'Redis']}
            />
          </FormField>
        </div>

        <FormField
          label="Engineering Blog / News RSS Feeds (HTTPS)"
          hint="Optional RSS/Atom feeds ingested automatically alongside grounded Google Search."
        >
          <TagInput
            value={rssFeeds}
            onChange={setRssFeeds}
            maxTags={5}
            placeholder="https://company.com/blog/rss.xml"
          />
        </FormField>

        <FormField label="Research Notes" htmlFor="tgt-notes">
          <Textarea
            id="tgt-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Engineering blog insights, hiring signals, product initiatives, mutual connections..."
          />
        </FormField>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Key Contacts ({contacts.length})
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={addContactRow}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Contact
            </Button>
          </div>
          {contacts.map((contact, idx) => (
            <div
              key={contact.id}
              className="grid gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <Input
                  value={contact.name}
                  onChange={(e) => updateContact(idx, 'name', e.target.value)}
                  placeholder="Name"
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  value={contact.role}
                  onChange={(e) => updateContact(idx, 'role', e.target.value)}
                  placeholder="Role / Team"
                />
              </div>
              <div className="sm:col-span-5">
                <Input
                  value={contact.linkedinUrl}
                  onChange={(e) => updateContact(idx, 'linkedinUrl', e.target.value)}
                  placeholder="https://www.linkedin.com/in/..."
                />
              </div>
              <div className="flex items-center justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removeContact(idx)}
                  aria-label="Remove contact"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="sm:col-span-12">
                <Input
                  value={contact.note}
                  onChange={(e) => updateContact(idx, 'note', e.target.value)}
                  placeholder="Context / outreach note"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
