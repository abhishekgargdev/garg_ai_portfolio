import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Download, FileText, Mail } from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { SectionHeader } from '@/components/ui/section-header';
import { BackToTopButton } from '@/components/public/back-to-top';
import { PublicFooter } from '@/components/public/footer';
import { PageViewTracker } from '@/components/public/page-view-tracker';
import { publicPortfolioService } from '@/services/public-portfolio.service';
import { profileService } from '@/services/profile.service';
import { resumeService } from '@/services/resume.service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Resume — Abhishek Garg',
  description:
    'Download Abhishek Garg’s latest ATS-ready PDF, DOCX, or plain-text resume and explore career highlights.',
};

export default async function ResumePage() {
  const [{ settings }, { profile }, defaultResume] = await Promise.all([
    publicPortfolioService.getPublicSettings(),
    profileService.getPublicProfile(),
    resumeService.getDefaultVersion().catch(() => null),
  ]);

  const downloadPdfUrl = `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=pdf`;
  const downloadDocxUrl = `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=docx`;
  const downloadTxtUrl = `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=txt`;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <PageViewTracker />
      <main
        id="main-content"
        tabIndex={-1}
        className="container-page space-y-10 pb-24 pt-24 md:pt-28 focus:outline-none"
      >
        <SectionHeader
          eyebrow="CURRICULUM VITAE"
          title="Resume & Career Snapshot"
          subtitle="Download the latest ATS-friendly resume generated directly from Abhishek Garg's live portfolio database."
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-teal)]">
                {profile.roles[0] || 'Senior AI & Full Stack Engineer'}
              </p>
              <h2 className="text-2xl font-bold text-[var(--text-primary)]">{profile.fullName}</h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {profile.headline}
              </p>
            </div>

            {defaultResume && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">
                  Active Version: {defaultResume.title}
                </p>
                {defaultResume.targetRole && (
                  <p className="mt-1">Target Role: {defaultResume.targetRole}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={downloadPdfUrl}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-5 text-sm font-semibold text-[var(--text-on-accent)]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download PDF</span>
              </a>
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
          </div>

          <aside className="space-y-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:col-span-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Quick Links</h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Want to explore detailed architecture case studies or discuss a role directly?
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <Link
                href={PUBLIC_ROUTES.PROJECTS}
                className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
              >
                <span>View Engineering Case Studies</span>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
              </Link>
              <Link
                href={PUBLIC_ROUTES.CONTACT}
                className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
              >
                <span>Contact Abhishek</span>
                <Mail className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
              </Link>
            </div>
          </aside>
        </div>
      </main>
      <PublicFooter settings={settings} />
      <BackToTopButton />
    </div>
  );
}
