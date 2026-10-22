'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

const DynamicChatbotWidget = dynamic(
  () => import('@/components/public/chatbot/chatbot-widget').then((mod) => mod.ChatbotWidget),
  { ssr: false, loading: () => null },
);

/**
 * Lazily mounts the public ChatbotWidget on non-admin routes via next/dynamic
 * so the bundle never blocks or slows first paint.
 */
export function ChatbotWidgetLoader() {
  const pathname = usePathname() || '/';
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/preview')
  ) {
    return null;
  }

  return <DynamicChatbotWidget />;
}
