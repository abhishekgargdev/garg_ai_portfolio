import { PublicActivitySkeleton } from '@/components/public/activity';

export default function PublicActivityLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <PublicActivitySkeleton />
    </div>
  );
}
