import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert, Eye, ArrowLeft } from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { loadPreviewDraft, verifyPreviewToken } from '@/lib/preview-token';
import { getSectionConfig } from '@/sections/registry';
import { ProfilePreviewRenderer } from '@/components/admin/profile/profile-preview-renderer';

export const metadata: Metadata = {
  title: 'Draft Preview — Admin Only',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const dynamic = 'force-dynamic';

interface PreviewPageProps {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ token?: string }>;
}

export default async function SignedDraftPreviewPage({ params, searchParams }: PreviewPageProps) {
  const { section } = await params;
  const { token } = await searchParams;

  if (!token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
        <div className="max-w-md space-y-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-warning)]" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            Preview token required
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Draft previews are restricted to signed links generated from the admin CMS.
          </p>
          <Link
            href={ADMIN_ROUTES.DASHBOARD}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-solid)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Return to Admin
          </Link>
        </div>
      </main>
    );
  }

  const verified = await verifyPreviewToken(token, section);
  if (!verified) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
        <div className="max-w-md space-y-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-danger)]" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            Preview link invalid or expired
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Signed preview links expire after 15 minutes. Generate a fresh preview link from the
            editor tab.
          </p>
          <Link
            href={ADMIN_ROUTES.DASHBOARD}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-solid)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Return to Admin
          </Link>
        </div>
      </main>
    );
  }

  const draft = await loadPreviewDraft(verified.draftId);
  if (!draft) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
        <div className="max-w-md space-y-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-warning)]" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Draft expired</h1>
          <p className="text-sm text-[var(--text-muted)]">
            This unsaved draft snapshot has expired from cache. Click &ldquo;Refresh preview
            link&rdquo; in the editor to generate a new one.
          </p>
          <Link
            href={ADMIN_ROUTES.DASHBOARD}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-solid)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Return to Admin
          </Link>
        </div>
      </main>
    );
  }

  const config = getSectionConfig(section);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="sticky top-0 z-50 border-b border-[var(--border-accent)] bg-[var(--bg-surface)]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="container-page flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[var(--accent-solid)]" />
            <span className="font-semibold text-[var(--text-primary)]">
              Draft Preview — Admin Only
            </span>
            <span className="text-[var(--text-muted)]">
              · Section: {config?.label ?? section} · Signed for {verified.adminEmail}
            </span>
          </div>
          <Link
            href={config?.adminPath ?? ADMIN_ROUTES.SECTION(section)}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent-solid)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Editor
          </Link>
        </div>
      </div>

      <main className="py-6">
        {section.toLowerCase() === 'profile' ? (
          <ProfilePreviewRenderer draft={draft} />
        ) : config?.publicRenderer ? (
          <div className="container-page">{config.publicRenderer(draft)}</div>
        ) : (
          <div className="container-page">
            <pre className="overflow-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 font-mono text-xs text-[var(--text-secondary)]">
              {JSON.stringify(draft, null, 2)}
            </pre>
          </div>
        )}
      </main>
    </div>
  );
}
