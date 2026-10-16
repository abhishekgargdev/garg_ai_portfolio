import { redirect } from 'next/navigation';
import { ADMIN_ROUTES } from '@/constants/routes';

export default function LegacyInboxRedirectPage() {
  redirect(ADMIN_ROUTES.QUERIES);
}
