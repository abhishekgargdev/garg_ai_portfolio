'use client';

import { useEffect, useRef, useState } from 'react';
import { FileCheck2, FolderClock, Sparkles } from 'lucide-react';
import { Badge, Tabs, useToast } from '@/components/ui';
import {
  RESUME_DEFAULT_SECTION_ORDER,
  type ResumeExportFormat,
} from '@/constants/resume';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { EUROPASS_SECTION_ORDER, getCountryRule } from '@/lib/resume/countryRules';
import type {
  AtsCheckReport,
  JdAnalysisResult,
  RenderResumeJsonResponse,
  ResumeSelectedContent,
  ResumeStyleConfig,
  ResumeTargetInput,
  ResumeVersionRecord,
} from '@/types/resume';
import { StepAnalyze } from './step-analyze';
import { StepContent } from './step-content';
import { StepStylePreview } from './step-style-preview';
import { StepTarget } from './step-target';
import { VersionsManager } from './versions-manager';
import { WizardStepper, type ResumeWizardStep } from './wizard-stepper';

const DEFAULT_TARGET: ResumeTargetInput = {
  mode: 'general',
  targetJobTitle: 'Senior AI & Full Stack Engineer',
  company: '',
  country: 'india',
  seniority: 'senior',
  yearsOfExperience: 4,
  pageLimit: 1,
  roleTemplateId: '',
  euStyle: 'standard',
  jdText: '',
  jdUrl: '',
};

const DEFAULT_STYLE: ResumeStyleConfig = {
  templateKey: 'classic',
  fontSize: 'md',
  margins: 'normal',
  sectionOrder: RESUME_DEFAULT_SECTION_ORDER,
  showKeywordsSection: true,
  euStyle: 'standard',
};

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ResumeWorkspace() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'builder' | 'versions'>('builder');
  const [versionsRefresh, setVersionsRefresh] = useState(0);

  const [step, setStep] = useState<ResumeWizardStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<ResumeWizardStep>(1);

  const [target, setTarget] = useState<ResumeTargetInput>(DEFAULT_TARGET);
  const [jdAnalysis, setJdAnalysis] = useState<JdAnalysisResult | null>(null);
  const [addedEvidenceKeywords, setAddedEvidenceKeywords] = useState<string[]>([]);
  const [selectedContent, setSelectedContent] = useState<ResumeSelectedContent | null>(null);
  const [style, setStyle] = useState<ResumeStyleConfig>(DEFAULT_STYLE);
  const [versionTitle, setVersionTitle] = useState('');

  const [atsReport, setAtsReport] = useState<AtsCheckReport | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const pdfBlobUrlRef = useRef<string | null>(null);

  const [isStep1Busy, setIsStep1Busy] = useState(false);
  const [isGeneratingContent, setIsGeneratingContent] = useState(false);
  const [isRenderingPdf, setIsRenderingPdf] = useState(false);
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ResumeExportFormat | null>(null);

  const updatePdfBlobUrl = (nextUrl: string | null) => {
    if (pdfBlobUrlRef.current) {
      URL.revokeObjectURL(pdfBlobUrlRef.current);
    }
    pdfBlobUrlRef.current = nextUrl;
    setPdfBlobUrl(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (pdfBlobUrlRef.current) {
        URL.revokeObjectURL(pdfBlobUrlRef.current);
      }
    };
  }, []);

  const advanceStep = (next: ResumeWizardStep) => {
    setStep(next);
    setMaxReachedStep((prev) => (next > prev ? next : prev));
  };

  const syncCountrySectionDefaults = (nextTarget: ResumeTargetInput) => {
    const rule = getCountryRule(nextTarget.country);
    const nextOrder =
      nextTarget.country === 'uk_eu' && nextTarget.euStyle === 'europass'
        ? [...EUROPASS_SECTION_ORDER, 'keywords' as const]
        : [...rule.recommendedSectionOrder, 'keywords' as const];

    setStyle((prev) => ({
      ...prev,
      euStyle: nextTarget.euStyle,
      sectionOrder: nextOrder,
    }));
  };

  const runContentGeneration = async (
    currentTarget: ResumeTargetInput,
    currentAnalysis: JdAnalysisResult | null,
    evidenceKeywords: string[],
  ) => {
    setIsGeneratingContent(true);
    try {
      const res = await http.post<ResumeSelectedContent>(
        API_ROUTES.ADMIN_RESUME_GENERATE_CONTENT,
        {
          target: currentTarget,
          jdAnalysis: currentAnalysis,
          addedEvidenceKeywords: evidenceKeywords,
          rewriteWithAi: true,
        },
        { timeoutMs: 60_000 },
      );
      setSelectedContent(res.data);
      syncCountrySectionDefaults(currentTarget);
      if (!versionTitle.trim()) {
        const autoTitle = currentTarget.company
          ? `${currentTarget.targetJobTitle} — ${currentTarget.company}`
          : `${currentTarget.targetJobTitle} (${getCountryRule(currentTarget.country).label})`;
        setVersionTitle(autoTitle);
      }
      updatePdfBlobUrl(null);
      setAtsReport(null);
      advanceStep(3);
      toast({
        title: 'Tailored resume content ready',
        description: 'Bullets rewritten from your verified portfolio data.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Content generation failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setIsGeneratingContent(false);
    }
  };

  const handleStep1Next = async () => {
    if (target.targetJobTitle.trim().length < 2) {
      toast({ title: 'Enter a Target Job Title first', variant: 'error' });
      return;
    }

    if (target.mode === 'jd') {
      if (!target.jdText.trim() && !target.jdUrl.trim()) {
        toast({
          title: 'Job Description required',
          description: 'Paste JD text or provide a public job posting URL.',
          variant: 'error',
        });
        return;
      }

      setIsStep1Busy(true);
      try {
        const res = await http.post<JdAnalysisResult>(
          API_ROUTES.ADMIN_RESUME_ANALYZE_JD,
          {
            jdText: target.jdText,
            jdUrl: target.jdUrl,
            targetJobTitle: target.targetJobTitle,
            company: target.company,
            country: target.country,
          },
          { timeoutMs: 60_000 },
        );

        setJdAnalysis(res.data);
        setAddedEvidenceKeywords([]);
        setTarget((prev) => ({
          ...prev,
          jdText: res.data.cleanedJdText || prev.jdText,
          targetJobTitle: prev.targetJobTitle || res.data.extractedRole,
          company: prev.company || res.data.extractedCompany,
        }));
        advanceStep(2);
        toast({
          title: `JD Analyzed — ${res.data.matchScore}/100 Match`,
          description: `${res.data.matchedKeywords.length} verified matches, ${res.data.missingSkills.length} honest gaps.`,
          variant: 'success',
        });
      } catch (err) {
        toast({
          title: 'JD analysis failed',
          description: err instanceof Error ? err.message : 'Could not analyze job description.',
          variant: 'error',
        });
      } finally {
        setIsStep1Busy(false);
      }
      return;
    }

    setIsStep1Busy(true);
    try {
      setJdAnalysis(null);
      await runContentGeneration(target, null, []);
    } finally {
      setIsStep1Busy(false);
    }
  };

  const handleRenderPdf = async (saveVersion: boolean) => {
    if (!selectedContent) return;
    if (saveVersion) {
      setIsSavingVersion(true);
    } else {
      setIsRenderingPdf(true);
    }

    try {
      const res = await http.post<RenderResumeJsonResponse>(
        API_ROUTES.ADMIN_RESUME_RENDER,
        {
          title: versionTitle.trim(),
          target,
          jdAnalysis,
          selectedContent,
          style,
          format: 'pdf',
          saveVersion,
          download: false,
        },
        { timeoutMs: 60_000 },
      );

      const blob = base64ToBlob(res.data.fileBase64, res.data.mimeType);
      updatePdfBlobUrl(URL.createObjectURL(blob));
      setAtsReport(res.data.atsReport);

      if (saveVersion) {
        setVersionsRefresh((n) => n + 1);
        toast({
          title: 'Resume PDF generated & saved',
          description: `ATS Score ${res.data.atsReport.score}/100 · ${res.data.filename}`,
          variant: 'success',
        });
      } else {
        toast({
          title: `PDF Rendered — ATS Score ${res.data.atsReport.score}/100`,
          description: `${res.data.atsReport.extractedWordCount} selectable words verified.`,
          variant: 'success',
        });
      }
    } catch (err) {
      toast({
        title: saveVersion ? 'Save failed' : 'PDF render failed',
        description: err instanceof Error ? err.message : 'Could not render PDF.',
        variant: 'error',
      });
    } finally {
      setIsRenderingPdf(false);
      setIsSavingVersion(false);
    }
  };

  const handleExportFormat = async (format: ResumeExportFormat) => {
    if (!selectedContent) return;
    setExportingFormat(format);
    try {
      const res = await http.post<RenderResumeJsonResponse>(
        API_ROUTES.ADMIN_RESUME_RENDER,
        {
          title: versionTitle.trim(),
          target,
          jdAnalysis,
          selectedContent,
          style,
          format,
          saveVersion: false,
          download: false,
        },
        { timeoutMs: 60_000 },
      );

      const blob = base64ToBlob(res.data.fileBase64, res.data.mimeType);
      triggerBlobDownload(blob, res.data.filename);
      setAtsReport(res.data.atsReport);
      if (format === 'pdf') {
        updatePdfBlobUrl(URL.createObjectURL(blob));
      }
      toast({
        title: `Downloaded ${format.toUpperCase()}`,
        description: res.data.filename,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: `${format.toUpperCase()} export failed`,
        description: err instanceof Error ? err.message : 'Could not export file.',
        variant: 'error',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleLoadVersionInEditor = (version: ResumeVersionRecord) => {
    setTarget({
      mode: version.mode,
      targetJobTitle: version.targetRole,
      company: version.company,
      country: version.country,
      seniority: 'senior',
      yearsOfExperience: 4,
      pageLimit: getCountryRule(version.country).defaultMaxPages,
      roleTemplateId: '',
      euStyle: version.style.euStyle ?? 'standard',
      jdText: version.jdText,
      jdUrl: version.jdUrl,
    });
    setJdAnalysis(version.jdAnalysis);
    setSelectedContent(version.selectedContent);
    setStyle(version.style);
    setVersionTitle(version.title);
    setAtsReport(version.atsReport);
    updatePdfBlobUrl(null);
    setMaxReachedStep(4);
    setStep(4);
    setActiveTab('builder');
    toast({
      title: `Loaded "${version.title}" into editor`,
      variant: 'success',
    });
  };

  const handleStartNew = () => {
    setTarget(DEFAULT_TARGET);
    setJdAnalysis(null);
    setAddedEvidenceKeywords([]);
    setSelectedContent(null);
    setStyle(DEFAULT_STYLE);
    setVersionTitle('');
    setAtsReport(null);
    updatePdfBlobUrl(null);
    setStep(1);
    setMaxReachedStep(1);
    setActiveTab('builder');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              ATS Resume Studio
            </h1>
            <Badge variant="accent">@react-pdf/renderer</Badge>
            <Badge variant="neutral">PDF · DOCX · TXT</Badge>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
            Build single-column, country-compliant, ATS-verified resumes grounded strictly in your
            portfolio database, compare versions, generate 250-word cover letters, and publish your
            public default resume.
          </p>
        </div>

        <Tabs
          layoutGroupId="resume-studio-tabs"
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as 'builder' | 'versions')}
          tabs={[
            {
              id: 'builder',
              label: 'Resume Builder',
              icon: <Sparkles className="h-3.5 w-3.5" />,
            },
            {
              id: 'versions',
              label: 'Saved Versions',
              icon: <FolderClock className="h-3.5 w-3.5" />,
            },
          ]}
        />
      </div>

      {activeTab === 'versions' ? (
        <VersionsManager
          refreshSignal={versionsRefresh}
          onLoadInEditor={handleLoadVersionInEditor}
          onStartNew={handleStartNew}
        />
      ) : (
        <div className="space-y-6">
          <WizardStepper
            currentStep={step}
            maxReachedStep={maxReachedStep}
            isJdMode={target.mode === 'jd'}
            onSelectStep={(nextStep) => setStep(nextStep)}
          />

          {step === 1 && (
            <StepTarget
              target={target}
              onChange={setTarget}
              isBusy={isStep1Busy || isGeneratingContent}
              onNext={() => void handleStep1Next()}
            />
          )}

          {step === 2 && jdAnalysis && (
            <StepAnalyze
              analysis={jdAnalysis}
              addedEvidenceKeywords={addedEvidenceKeywords}
              onToggleEvidenceKeyword={(keyword) =>
                setAddedEvidenceKeywords((prev) =>
                  prev.includes(keyword)
                    ? prev.filter((k) => k !== keyword)
                    : [...prev, keyword],
                )
              }
              isGeneratingContent={isGeneratingContent}
              onBack={() => setStep(1)}
              onContinue={() =>
                void runContentGeneration(target, jdAnalysis, addedEvidenceKeywords)
              }
            />
          )}

          {step === 3 && selectedContent && (
            <StepContent
              content={selectedContent}
              country={target.country}
              onChange={(next) => {
                setSelectedContent(next);
                updatePdfBlobUrl(null);
              }}
              isRewriting={isGeneratingContent}
              onRegenerateWithAi={() =>
                void runContentGeneration(target, jdAnalysis, addedEvidenceKeywords)
              }
              onBack={() => setStep(target.mode === 'jd' && jdAnalysis ? 2 : 1)}
              onContinue={() => advanceStep(4)}
            />
          )}

          {step === 4 && selectedContent && (
            <StepStylePreview
              target={target}
              content={selectedContent}
              style={style}
              versionTitle={versionTitle}
              onVersionTitleChange={setVersionTitle}
              onStyleChange={(next) => {
                setStyle(next);
                updatePdfBlobUrl(null);
              }}
              pdfBlobUrl={pdfBlobUrl}
              atsReport={atsReport}
              isRenderingPdf={isRenderingPdf}
              isSavingVersion={isSavingVersion}
              exportingFormat={exportingFormat}
              onRenderPdfPreview={() => void handleRenderPdf(false)}
              onSaveVersion={() => void handleRenderPdf(true)}
              onExportFormat={(fmt) => void handleExportFormat(fmt)}
              onBack={() => setStep(3)}
            />
          )}

          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <FileCheck2 className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
            <span>
              ATS Guardrail active: single-column layout, selectable Helvetica text, visible URLs,
              and zero invented skills or metrics.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
