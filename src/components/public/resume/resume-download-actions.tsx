'use client';

import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import {
  downloadResumePdfClient,
  type ClientResumeDocumentData,
} from '@/lib/resume/client-pdf-download';
import { Button, useToast } from '@/components/ui';

export interface ResumeDownloadActionsProps {
  resumeData: ClientResumeDocumentData | null;
  resumeEnabled: boolean;
}

export function ResumeDownloadActions({
  resumeData,
  resumeEnabled,
}: ResumeDownloadActionsProps) {
  const { toast } = useToast();
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const downloadDocxUrl = `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=docx`;
  const downloadTxtUrl = `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=txt`;

  const handleDownloadPdf = async () => {
    if (downloadingPdf || !resumeEnabled) return;
    setDownloadingPdf(true);
    try {
      const filename = await downloadResumePdfClient(resumeData);
      toast({
        variant: 'success',
        title: 'Resume downloaded',
        description: `${filename} created via @react-pdf/renderer.`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'PDF download failed',
        description: err instanceof Error ? err.message : 'Unable to generate PDF resume.',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button
        type="button"
        variant="primary"
        size="lg"
        isLoading={downloadingPdf}
        disabled={!resumeEnabled}
        onClick={() => void handleDownloadPdf()}
        leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
      >
        <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
      </Button>
      <a
        href={downloadDocxUrl}
        className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        <span>DOCX</span>
      </a>
      <a
        href={downloadTxtUrl}
        className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        <span>Plain Text</span>
      </a>
    </div>
  );
}
