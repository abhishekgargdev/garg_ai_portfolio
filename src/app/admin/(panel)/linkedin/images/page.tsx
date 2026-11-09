import type { Metadata } from 'next';
import { ImageWorklistWorkspace } from '@/components/admin/linkedin';

export const metadata: Metadata = {
  title: 'Post Images Worklist | Admin',
  description: 'Manage LinkedIn post image prompts, uploads, and brand visual style.',
  robots: { index: false, follow: false },
};

export default function AdminLinkedinImagesPage() {
  return <ImageWorklistWorkspace />;
}
