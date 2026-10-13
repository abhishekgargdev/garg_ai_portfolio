import type { Metadata } from 'next';
import { ProfileAdminView } from '@/components/admin/profile';

export const metadata: Metadata = {
  title: 'Profile, About & Layout — Admin',
  robots: { index: false, follow: false },
};

export default function AdminProfilePage() {
  return <ProfileAdminView />;
}
