'use client';

import { useRouter } from 'next/navigation';
import { ADMIN_ROUTES } from '@/constants/routes';
import { LinkedinSubnav } from '@/components/admin/linkedin/linkedin-subnav';
import { NewsFeedTab } from '@/components/admin/linkedin/news-feed-tab';
import type { NewsIdeaRecord } from '@/types/news';

export function NewsWorkspace() {
  const router = useRouter();

  const handleCreatePostFromNews = (item: NewsIdeaRecord) => {
    const params = new URLSearchParams({
      source: 'news',
      newsId: item.id,
      topic: item.title,
    });
    router.push(`${ADMIN_ROUTES.LINKEDIN}?${params.toString()}`);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Tech &amp; AI News Engine
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Curated engineering stories scored for LinkedIn thought-leadership posts.
        </p>
      </div>

      <LinkedinSubnav />

      <NewsFeedTab onCreatePostFromNews={handleCreatePostFromNews} />
    </div>
  );
}
