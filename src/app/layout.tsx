import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { PwaProvider } from '@/components/pwa';
import { GlobalLoader } from '@/components/ui/global-loader';
import { RouteProgress } from '@/components/ui/route-progress';
import { ToastProvider } from '@/components/ui/toast';
import { ChatbotWidgetLoader } from '@/components/public/chatbot';
import { PublicNavProvider } from '@/components/public/nav';
import './globals.css';

const rubik = localFont({
  src: './fonts/rubik-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-rubik',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0B1220' },
    { media: '(prefers-color-scheme: light)', color: '#F6F8FB' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
  description:
    'Personal portfolio of Abhishek Garg, Senior AI & Full Stack Engineer specializing in Next.js, TypeScript, Node.js, MongoDB, Redis, and production LLM systems.',
  applicationName: 'Abhishek Garg Portfolio',
  appleWebApp: {
    capable: true,
    title: 'Abhishek Garg',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
    description:
      'Personal portfolio of Abhishek Garg, Senior AI & Full Stack Engineer specializing in Next.js, TypeScript, Node.js, MongoDB, Redis, and production LLM systems.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={rubik.variable} suppressHydrationWarning>
      <body
        className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased"
        suppressHydrationWarning
      >
        <ToastProvider>
          <PwaProvider>
            <GlobalLoader />
            <RouteProgress />
            <PublicNavProvider />
            {children}
            <ChatbotWidgetLoader />
          </PwaProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
