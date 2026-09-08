import { redirect } from 'next/navigation';
import { ADMIN_ROUTES } from '@/constants/routes';
import { getServerAdminSession } from '@/lib/auth';
import { buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Admin Sign In',
  noIndex: true,
});

export const dynamic = 'force-dynamic';

/**
 * Convenience `/login` alias: redirects authenticated admins straight to `/admin`
 * and unauthenticated visitors to `/admin/login`.
 */
export default async function LoginRedirectPage() {
  const session = await getServerAdminSession();
  if (session) {
    redirect(ADMIN_ROUTES.DASHBOARD);
  }
  redirect(ADMIN_ROUTES.LOGIN);
}
