import { SectionManager } from '@/components/admin/section-manager';

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  return <SectionManager sectionKey={section} />;
}
