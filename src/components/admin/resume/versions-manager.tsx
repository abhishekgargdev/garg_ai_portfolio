'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  GitCompare,
  Mail,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { getCountryRule } from '@/lib/resume/countryRules';
import { cn } from '@/lib/utils';
import type { ResumeVersionRecord } from '@/types/resume';
import { ResumeVersionsSkeleton } from './resume-skeleton';

export interface VersionsManagerProps {
  refreshSignal: number;
  onLoadInEditor: (version: ResumeVersionRecord) => void;
  onStartNew: () => void;
}

interface CoverLetterResponse {
  version: ResumeVersionRecord;
  coverLetter: string;
  wordCount: number;
  usedAchievements: string[];
}

export function VersionsManager({
  refreshSignal,
  onLoadInEditor,
  onStartNew,
}: VersionsManagerProps) {
  const { toast } = useToast();
  const [versions, setVersions] = useState<ResumeVersionRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [pendingDefault, setPendingDefault] = useState<ResumeVersionRecord | null>(null);
  const [isSettingDefault, setIsSettingDefault] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<ResumeVersionRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const [coverLetterTarget, setCoverLetterTarget] = useState<ResumeVersionRecord | null>(null);
  const [coverTone, setCoverTone] = useState<'confident' | 'concise' | 'warm'>('confident');
  const [coverNotes, setCoverNotes] = useState('');
  const [coverText, setCoverText] = useState('');
  const [coverWords, setCoverWords] = useState(0);
  const [coverAchievements, setCoverAchievements] = useState<string[]>([]);
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [copiedCover, setCopiedCover] = useState(false);

  const fetchVersions = useCallback(async (q: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const url = q.trim()
        ? `${API_ROUTES.ADMIN_RESUME_VERSIONS}?q=${encodeURIComponent(q.trim())}`
        : API_ROUTES.ADMIN_RESUME_VERSIONS;
      const res = await http.get<{ items: ResumeVersionRecord[] }>(url);
      setVersions(res.data.items);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load saved resume versions.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchVersions(searchQuery);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, refreshSignal, fetchVersions]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleDuplicate = async (version: ResumeVersionRecord) => {
    setDuplicatingId(version.id);
    try {
      const res = await http.post<ResumeVersionRecord>(API_ROUTES.ADMIN_RESUME_VERSIONS, {
        versionId: version.id,
        title: `${version.title} (Copy)`,
      });
      setVersions((prev) => [res.data, ...prev]);
      toast({ title: 'Resume version duplicated', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Duplicate failed',
        description: err instanceof Error ? err.message : 'Could not duplicate version.',
        variant: 'error',
      });
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDefault = async () => {
    if (!pendingDefault) return;
    setIsSettingDefault(true);
    try {
      await http.post<ResumeVersionRecord>(API_ROUTES.ADMIN_RESUME_SET_DEFAULT, {
        versionId: pendingDefault.id,
      });
      setVersions((prev) =>
        prev.map((v) => ({
          ...v,
          isDefault: v.id === pendingDefault.id,
        })),
      );
      toast({
        title: 'Public default resume updated',
        description: 'The Home page "Download Resume" button now serves this PDF.',
        variant: 'success',
      });
      setPendingDefault(null);
    } catch (err) {
      toast({
        title: 'Failed to set default resume',
        description: err instanceof Error ? err.message : 'Could not update public default.',
        variant: 'error',
      });
    } finally {
      setIsSettingDefault(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_RESUME_VERSION_ITEM(pendingDelete.id));
      setVersions((prev) => prev.filter((v) => v.id !== pendingDelete.id));
      setCompareIds((prev) => prev.filter((id) => id !== pendingDelete.id));
      toast({ title: 'Resume version deleted', variant: 'success' });
      setPendingDelete(null);
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete version.',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const openCoverLetterModal = (version: ResumeVersionRecord) => {
    setCoverLetterTarget(version);
    setCoverNotes('');
    setCoverText(version.coverLetter || '');
    setCoverWords(
      version.coverLetter ? version.coverLetter.trim().split(/\s+/).filter(Boolean).length : 0,
    );
    setCoverAchievements([]);
    setCopiedCover(false);
  };

  const handleGenerateCoverLetter = async () => {
    if (!coverLetterTarget) return;
    setIsGeneratingCover(true);
    try {
      const res = await http.post<CoverLetterResponse>(
        API_ROUTES.ADMIN_RESUME_COVER_LETTER,
        {
          versionId: coverLetterTarget.id,
          tone: coverTone,
          customNotes: coverNotes,
        },
        { timeoutMs: 60_000 },
      );
      setCoverText(res.data.coverLetter);
      setCoverWords(res.data.wordCount);
      setCoverAchievements(res.data.usedAchievements);
      setVersions((prev) =>
        prev.map((v) => (v.id === res.data.version.id ? res.data.version : v)),
      );
      toast({ title: 'Cover letter generated and saved to version', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Cover letter generation failed',
        description: err instanceof Error ? err.message : 'AI generation error.',
        variant: 'error',
      });
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const handleCopyCoverLetter = async () => {
    if (!coverText) return;
    try {
      await navigator.clipboard.writeText(coverText);
      setCopiedCover(true);
      toast({ title: 'Cover letter copied to clipboard', variant: 'success' });
      setTimeout(() => setCopiedCover(false), 2000);
    } catch {
      toast({ title: 'Copy failed — select text manually', variant: 'error' });
    }
  };

  const comparedVersions = compareIds
    .map((id) => versions.find((v) => v.id === id))
    .filter((v): v is ResumeVersionRecord => Boolean(v));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, target role, company, or country..."
            aria-label="Search saved resume versions"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={comparedVersions.length !== 2}
            leftIcon={<GitCompare className="h-4 w-4" />}
            onClick={() => setCompareOpen(true)}
          >
            Compare Selected ({comparedVersions.length}/2)
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<FilePlus2 className="h-4 w-4" />}
            onClick={onStartNew}
          >
            New Tailored Resume
          </Button>
        </div>
      </div>

      {isLoading ? (
        <ResumeVersionsSkeleton />
      ) : errorMessage ? (
        <ErrorState
          title="Could not load saved resumes"
          description={errorMessage}
          onRetry={() => void fetchVersions(searchQuery)}
        />
      ) : versions.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title={searchQuery ? 'No matching resume versions' : 'No saved resume versions yet'}
          description={
            searchQuery
              ? 'Try clearing or adjusting your search query.'
              : 'Generate your first ATS-checked resume in the Builder tab to store, compare, and publish it.'
          }
          action={
            <Button variant="primary" size="sm" onClick={onStartNew}>
              Open Resume Builder
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {versions.map((version) => {
            const isSelectedForCompare = compareIds.includes(version.id);
            const countryLabel = getCountryRule(version.country).label;
            return (
              <Card
                key={version.id}
                className={cn(
                  'flex flex-col justify-between gap-4 transition-colors',
                  isSelectedForCompare && 'border-[var(--border-accent)] bg-[var(--accent-soft)]/30',
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {version.title}
                        </h3>
                        {version.isDefault && (
                          <Badge variant="success">
                            <Star className="h-3 w-3" />
                            Public Default
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {version.targetRole}
                        {version.company ? ` · ${version.company}` : ''}
                      </p>
                    </div>

                    <label className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelectedForCompare}
                        onChange={() => toggleCompare(version.id)}
                        className="h-4 w-4 accent-[var(--accent-solid)] cursor-pointer"
                      />
                      Compare
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{countryLabel}</Badge>
                    <Badge variant="neutral">{version.templateKey}</Badge>
                    {version.matchScore > 0 && (
                      <Badge variant="accent">JD Match: {version.matchScore}%</Badge>
                    )}
                    {version.atsReport && (
                      <Badge
                        variant={version.atsReport.score >= 85 ? 'success' : 'warning'}
                      >
                        ATS: {version.atsReport.score}/100
                      </Badge>
                    )}
                    {version.coverLetter && (
                      <Badge variant="neutral">Cover Letter Saved</Badge>
                    )}
                  </div>

                  <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {version.selectedContent.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {new Date(version.createdAt).toLocaleDateString()} · {version.filename}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => onLoadInEditor(version)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Mail className="h-3.5 w-3.5" />}
                      onClick={() => openCoverLetterModal(version)}
                    >
                      Cover Letter
                    </Button>
                    {!version.isDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Star className="h-3.5 w-3.5" />}
                        onClick={() => setPendingDefault(version)}
                      >
                        Set Default
                      </Button>
                    )}
                    {version.pdfUrl && (
                      <a
                        href={version.pdfUrl}
                        download={version.filename}
                        className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
                        aria-label={`Download ${version.filename}`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={duplicatingId === version.id}
                      aria-label="Duplicate version"
                      onClick={() => void handleDuplicate(version)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Delete version"
                      onClick={() => setPendingDelete(version)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDefault)}
        onClose={() => setPendingDefault(null)}
        onConfirm={handleConfirmDefault}
        title="Set as Public Default Resume?"
        description={
          pendingDefault
            ? `This will update the live Home page "Download Resume" button to serve "${pendingDefault.title}" (${pendingDefault.filename}) and invalidate public profile caches.`
            : ''
        }
        confirmLabel="Set as Public Default"
        variant="primary"
        isLoading={isSettingDefault}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Resume Version?"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.title}" and remove its stored PDF asset? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Version"
        variant="danger"
        isLoading={isDeleting}
      />

      <Modal
        open={compareOpen && comparedVersions.length === 2}
        onClose={() => setCompareOpen(false)}
        title="Compare Two Resume Versions"
        description="Side-by-side comparison of target alignment, ATS scores, summaries, and verified keywords."
        size="xl"
      >
        {comparedVersions.length === 2 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {comparedVersions.map((ver, idx) => {
              const other = comparedVersions[idx === 0 ? 1 : 0];
              const otherKeywords = new Set(
                other.selectedContent.matchedKeywords.map((k) => k.toLowerCase()),
              );
              return (
                <div
                  key={ver.id}
                  className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4"
                >
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      {ver.title}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)]">
                      {ver.targetRole}
                      {ver.company ? ` · ${ver.company}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="neutral">{getCountryRule(ver.country).label}</Badge>
                    <Badge variant="neutral">{ver.templateKey}</Badge>
                    <Badge variant="accent">JD Match: {ver.matchScore}%</Badge>
                    <Badge variant="success">ATS: {ver.atsReport?.score ?? '—'}/100</Badge>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Summary
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {ver.selectedContent.summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                      <span className="text-[var(--text-muted)]">Experiences: </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {ver.selectedContent.experiences.filter((e) => e.selected).length}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                      <span className="text-[var(--text-muted)]">Projects: </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {ver.selectedContent.projects.filter((p) => p.selected).length}
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Verified Keywords (accent = unique to this version)
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {ver.selectedContent.matchedKeywords.length === 0 ? (
                        <span className="text-xs text-[var(--text-muted)]">None recorded</span>
                      ) : (
                        ver.selectedContent.matchedKeywords.map((kw) => {
                          const isUnique = !otherKeywords.has(kw.toLowerCase());
                          return (
                            <Badge key={kw} variant={isUnique ? 'accent' : 'neutral'}>
                              {kw}
                            </Badge>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(coverLetterTarget)}
        onClose={() => setCoverLetterTarget(null)}
        title={
          coverLetterTarget ? `Cover Letter — ${coverLetterTarget.title}` : 'Cover Letter Generator'
        }
        description="Generates a ~250-word tailored cover letter grounded in the JD and your top 3 most relevant verified achievements."
        size="lg"
        footer={
          <div className="flex flex-wrap items-center gap-2">
            {coverText && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={
                  copiedCover ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
                }
                onClick={() => void handleCopyCoverLetter()}
              >
                {copiedCover ? 'Copied' : 'Copy Text'}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              isLoading={isGeneratingCover}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() => void handleGenerateCoverLetter()}
            >
              {coverText ? 'Regenerate (~250 words)' : 'Generate Cover Letter'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Tone" htmlFor="cover-letter-tone">
              <Select
                id="cover-letter-tone"
                value={coverTone}
                onChange={(e) =>
                  setCoverTone(e.target.value as 'confident' | 'concise' | 'warm')
                }
                options={[
                  { value: 'confident', label: 'Confident & Technical' },
                  { value: 'concise', label: 'Ultra-Concise Executive' },
                  { value: 'warm', label: 'Warm & Collaborative' },
                ]}
              />
            </FormField>
            <FormField label="Optional Angle / Note" htmlFor="cover-letter-notes">
              <Input
                id="cover-letter-notes"
                value={coverNotes}
                onChange={(e) => setCoverNotes(e.target.value)}
                placeholder="e.g., Emphasize low-latency RAG work"
              />
            </FormField>
          </div>

          {coverAchievements.length > 0 && (
            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Top 3 Verified Achievements Woven In
              </p>
              <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                {coverAchievements.map((ach, idx) => (
                  <li key={idx}>• {ach}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Cover Letter Body
              </span>
              {coverWords > 0 && (
                <Badge variant={coverWords <= 280 ? 'success' : 'warning'}>
                  {coverWords} words
                </Badge>
              )}
            </div>
            <Textarea
              rows={11}
              value={coverText}
              onChange={(e) => {
                setCoverText(e.target.value);
                setCoverWords(e.target.value.trim().split(/\s+/).filter(Boolean).length);
              }}
              placeholder="Click 'Generate Cover Letter' to draft a ~250-word tailored cover letter..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
