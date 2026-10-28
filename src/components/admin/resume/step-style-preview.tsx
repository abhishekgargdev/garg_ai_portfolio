'use client';

import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileDown,
  FileText,
  RefreshCw,
  Save,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Select,
  Switch,
} from '@/components/ui';
import {
  RESUME_FONT_SIZES,
  RESUME_MARGINS,
  RESUME_TEMPLATES,
  RESUME_TEMPLATE_META,
  type ResumeExportFormat,
  type ResumeFontSize,
  type ResumeMarginPreset,
  type ResumeSectionKey,
  type ResumeTemplateKey,
} from '@/constants/resume';
import { EUROPASS_SECTION_ORDER, getCountryRule } from '@/lib/resume/countryRules';
import { cn } from '@/lib/utils';
import type {
  AtsCheckReport,
  ResumeSelectedContent,
  ResumeStyleConfig,
  ResumeTargetInput,
} from '@/types/resume';
import { AtsCheckPanel } from './ats-check-panel';
import { ResumeHtmlPreview } from './resume-html-preview';

export interface StepStylePreviewProps {
  target: ResumeTargetInput;
  content: ResumeSelectedContent;
  style: ResumeStyleConfig;
  versionTitle: string;
  onVersionTitleChange: (next: string) => void;
  onStyleChange: (next: ResumeStyleConfig) => void;
  pdfBlobUrl: string | null;
  atsReport: AtsCheckReport | null;
  isRenderingPdf: boolean;
  isSavingVersion: boolean;
  exportingFormat: ResumeExportFormat | null;
  onRenderPdfPreview: () => void;
  onSaveVersion: () => void;
  onExportFormat: (format: ResumeExportFormat) => void;
  onBack: () => void;
}

const ZOOM_STEPS = [75, 90, 100, 115, 125] as const;

function moveSection(
  list: ResumeSectionKey[],
  from: number,
  to: number,
): ResumeSectionKey[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export function StepStylePreview({
  target,
  content,
  style,
  versionTitle,
  onVersionTitleChange,
  onStyleChange,
  pdfBlobUrl,
  atsReport,
  isRenderingPdf,
  isSavingVersion,
  exportingFormat,
  onRenderPdfPreview,
  onSaveVersion,
  onExportFormat,
  onBack,
}: StepStylePreviewProps) {
  const [previewMode, setPreviewMode] = useState<'html' | 'pdf'>('html');
  const [zoomIdx, setZoomIdx] = useState<number>(2); // 100%
  const [currentPage, setCurrentPage] = useState<number>(1);

  const countryRule = getCountryRule(target.country);
  const zoomPct = ZOOM_STEPS[zoomIdx] ?? 100;
  const totalPages = Math.max(1, atsReport?.estimatedPages ?? target.pageLimit);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const handleTemplateSelect = (templateKey: ResumeTemplateKey) => {
    const meta = RESUME_TEMPLATE_META[templateKey];
    onStyleChange({
      ...style,
      templateKey,
      fontSize: meta.defaultFontSize,
      margins: meta.defaultMargin,
    });
  };

  const handleSwitchToPdf = () => {
    setPreviewMode('pdf');
    if (!pdfBlobUrl && !isRenderingPdf) {
      onRenderPdfPreview();
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-4">
          <Card className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                ATS-Safe Templates
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                All templates enforce single-column flow, built-in selectable PDF fonts, and zero
                layout tables.
              </p>
            </div>

            <div className="space-y-2">
              {RESUME_TEMPLATES.map((key) => {
                const meta = RESUME_TEMPLATE_META[key];
                const active = style.templateKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleTemplateSelect(key)}
                    className={cn(
                      'w-full rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--border-accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {meta.label}
                      </span>
                      <Badge variant={active ? 'accent' : 'neutral'}>{key}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Font Size" htmlFor="style-font-size">
                <Select
                  id="style-font-size"
                  value={style.fontSize}
                  onChange={(e) =>
                    onStyleChange({ ...style, fontSize: e.target.value as ResumeFontSize })
                  }
                  options={RESUME_FONT_SIZES.map((sz) => ({
                    value: sz,
                    label: sz === 'sm' ? 'Small (9pt)' : sz === 'md' ? 'Medium (10pt)' : 'Large (11pt)',
                  }))}
                />
              </FormField>

              <FormField label="Page Margins" htmlFor="style-margins">
                <Select
                  id="style-margins"
                  value={style.margins}
                  onChange={(e) =>
                    onStyleChange({ ...style, margins: e.target.value as ResumeMarginPreset })
                  }
                  options={RESUME_MARGINS.map((m) => ({
                    value: m,
                    label: m === 'narrow' ? 'Narrow' : m === 'normal' ? 'Normal' : 'Wide',
                  }))}
                />
              </FormField>
            </div>

            <Switch
              id="style-show-keywords"
              checked={style.showKeywordsSection}
              onChange={(checked) =>
                onStyleChange({ ...style, showKeywordsSection: checked })
              }
              label="Show Core Keywords section (verified terms)"
            />
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Section Order</h3>
              {target.country === 'uk_eu' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onStyleChange({
                      ...style,
                      sectionOrder: [...EUROPASS_SECTION_ORDER, 'keywords'],
                    })
                  }
                >
                  Apply Europass Order
                </Button>
              )}
            </div>

            <div className="space-y-1.5">
              {style.sectionOrder.map((secKey, idx) => (
                <div
                  key={secKey}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                >
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {idx + 1}. {countryRule.sectionHeadings[secKey]}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={idx === 0}
                      aria-label={`Move ${secKey} up`}
                      onClick={() =>
                        onStyleChange({
                          ...style,
                          sectionOrder: moveSection(style.sectionOrder, idx, idx - 1),
                        })
                      }
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={idx === style.sectionOrder.length - 1}
                      aria-label={`Move ${secKey} down`}
                      onClick={() =>
                        onStyleChange({
                          ...style,
                          sectionOrder: moveSection(style.sectionOrder, idx, idx + 1),
                        })
                      }
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <FormField
              label="Version Title (for History)"
              htmlFor="resume-version-title"
              hint="Used to organize and compare saved resumes."
            >
              <Input
                id="resume-version-title"
                value={versionTitle}
                onChange={(e) => onVersionTitleChange(e.target.value)}
                placeholder={`${target.targetJobTitle}${target.company ? ` — ${target.company}` : ''}`}
              />
            </FormField>

            <div className="flex flex-col gap-2">
              <Button
                variant="primary"
                isLoading={isSavingVersion}
                leftIcon={<Save className="h-4 w-4" />}
                onClick={onSaveVersion}
              >
                Generate PDF &amp; Save Version
              </Button>
              <Button
                variant="secondary"
                isLoading={isRenderingPdf}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={onRenderPdfPreview}
              >
                Render PDF &amp; Run ATS Check
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3">
              <Button
                variant="outline"
                size="sm"
                isLoading={exportingFormat === 'pdf'}
                leftIcon={<FileDown className="h-3.5 w-3.5" />}
                onClick={() => onExportFormat('pdf')}
              >
                PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                isLoading={exportingFormat === 'docx'}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => onExportFormat('docx')}
              >
                DOCX
              </Button>
              <Button
                variant="outline"
                size="sm"
                isLoading={exportingFormat === 'txt'}
                leftIcon={<FileText className="h-3.5 w-3.5" />}
                onClick={() => onExportFormat('txt')}
              >
                TXT
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-4 xl:col-span-8">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  variant={previewMode === 'html' ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => setPreviewMode('html')}
                >
                  Live HTML Preview
                </Button>
                <Button
                  variant={previewMode === 'pdf' ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={<FileText className="h-3.5 w-3.5" />}
                  onClick={handleSwitchToPdf}
                >
                  Real PDF Preview
                </Button>
                <Badge variant="neutral">{countryRule.pageSize}</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={zoomIdx <= 0}
                    aria-label="Zoom out"
                    onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <span className="tabular-numerals min-w-11 text-center text-xs font-medium text-[var(--text-primary)]">
                    {zoomPct}%
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={zoomIdx >= ZOOM_STEPS.length - 1}
                    aria-label="Zoom in"
                    onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {previewMode === 'pdf' && (
                  <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={currentPage <= 1}
                      aria-label="Previous page"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="tabular-numerals px-1.5 text-xs text-[var(--text-primary)]">
                      Page {currentPage} / {totalPages}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      aria-label="Next page"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {previewMode === 'html' ? (
              <ResumeHtmlPreview
                content={content}
                style={style}
                country={target.country}
                zoomPct={zoomPct}
              />
            ) : pdfBlobUrl ? (
              <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                <iframe
                  key={`${pdfBlobUrl}-${currentPage}-${zoomPct}`}
                  title="Rendered ATS Resume PDF Preview"
                  src={`${pdfBlobUrl}#page=${currentPage}&zoom=${zoomPct}`}
                  className="h-[760px] w-full bg-white"
                />
              </div>
            ) : (
              <div className="flex h-[480px] flex-col items-center justify-center gap-3 rounded-[var(--radius-md)] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-6 text-center">
                <FileText className="h-8 w-8 text-[var(--accent-solid)]" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {isRenderingPdf
                    ? 'Rendering real server-side PDF via @react-pdf/renderer...'
                    : 'No PDF preview rendered yet'}
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isRenderingPdf}
                  onClick={onRenderPdfPreview}
                >
                  Render PDF Preview Now
                </Button>
              </div>
            )}
          </Card>

          <AtsCheckPanel
            report={atsReport}
            pageLimit={target.pageLimit}
            isLoading={isRenderingPdf || isSavingVersion}
          />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <Button variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={onBack}>
          Back to Content Selection
        </Button>
      </div>
    </div>
  );
}
