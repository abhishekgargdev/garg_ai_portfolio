import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ResumeBuilderSkeleton } from '@/components/admin/resume/resume-skeleton';
import { ErrorBoundary } from '@/components/ui';

const ResumeWorkspace = dynamic(
  () => import('@/components/admin/resume/resume-workspace').then((m) => m.ResumeWorkspace),
  { loading: () => <ResumeBuilderSkeleton /> },
);

export const metadata: Metadata = {
  title: 'ATS Resume Studio | Admin',
  description:
    'Generate country-compliant, ATS-verified PDF, DOCX, and TXT resumes tailored to job descriptions.',
};

export default function AdminResumePage() {
  return (
    <ErrorBoundary>
      <ResumeWorkspace />
    </ErrorBoundary>
  );
}
