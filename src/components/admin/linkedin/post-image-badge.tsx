'use client';

import { Image as ImageIcon, Sparkles, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LinkedinPostRecord } from '@/types/linkedin';

export interface PostImageBadgeProps {
  post: Pick<LinkedinPostRecord, 'image' | 'mediaUrl' | 'media'>;
  className?: string;
}

export function getPostImageDisplayState(
  post: Pick<LinkedinPostRecord, 'image' | 'mediaUrl' | 'media'>,
): {
  kind: 'attached' | 'prompt-ready' | 'needs-image' | 'none';
  label: string;
} {
  const hasUrl = Boolean(post.image?.asset?.url || post.mediaUrl || post.media?.[0]?.url);
  if (hasUrl || post.image?.status === 'attached' || post.image?.status === 'uploaded') {
    return {
      kind: 'attached',
      label: post.image?.status === 'uploaded' ? 'LinkedIn image ready' : 'Image attached',
    };
  }
  if ((post.image?.prompts?.length ?? 0) > 0 || post.image?.status === 'prompt_ready') {
    return { kind: 'prompt-ready', label: 'Prompt ready' };
  }
  if (post.image?.required) {
    return { kind: 'needs-image', label: 'Needs image' };
  }
  return { kind: 'none', label: 'No image' };
}

export function PostImageBadge({ post, className }: PostImageBadgeProps) {
  const state = getPostImageDisplayState(post);
  if (state.kind === 'none') return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-1.5 py-0.5 text-[10px] font-semibold',
        state.kind === 'attached' && 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
        state.kind === 'prompt-ready' && 'border-sky-500/40 bg-sky-500/15 text-sky-300',
        state.kind === 'needs-image' && 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        className,
      )}
    >
      {state.kind === 'attached' && <ImageIcon className="h-3 w-3" aria-hidden="true" />}
      {state.kind === 'prompt-ready' && <Sparkles className="h-3 w-3" aria-hidden="true" />}
      {state.kind === 'needs-image' && <AlertCircle className="h-3 w-3" aria-hidden="true" />}
      <span>{state.label}</span>
    </span>
  );
}
