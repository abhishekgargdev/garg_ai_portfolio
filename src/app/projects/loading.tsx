import { CardGridSkeleton } from '@/components/ui';

export default function ProjectsLoading() {
  return (
    <div className="container-page py-24">
      <CardGridSkeleton count={6} />
    </div>
  );
}
