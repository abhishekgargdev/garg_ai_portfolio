import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { AdminShell } from '@/components/admin/shell/admin-shell';
import { getAdminSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const session = await getAdminSession();
  if (!session) {
    redirect(ADMIN_ROUTES.LOGIN);
  }

  return <AdminShell adminEmail={session.email}>{children}</AdminShell>;
}
