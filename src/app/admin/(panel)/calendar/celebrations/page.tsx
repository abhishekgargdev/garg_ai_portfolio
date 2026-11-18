import type { Metadata } from 'next';
import { CelebrationsWorkspace } from '@/components/admin/celebrations';

export const metadata: Metadata = {
  title: 'Celebrations & Festival Verification | Portfolio Admin',
  robots: { index: false, follow: false },
};

export default async function AdminCelebrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const sp = await searchParams;
  return <CelebrationsWorkspace initialKey={sp.key} />;
}
