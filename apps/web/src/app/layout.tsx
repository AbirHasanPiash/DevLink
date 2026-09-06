import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/site-header';
import { getServerSession } from '@/lib/auth/server-session';
import { Providers } from './providers';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'DevLink — where developers write, argue and get better',
    template: '%s · DevLink',
  },
  description:
    'A community for working developers: write about what you shipped, argue about how, and keep a profile that shows what you can actually do.',
  applicationName: 'DevLink',
  openGraph: {
    type: 'website',
    siteName: 'DevLink',
    title: 'DevLink',
    description: 'Where developers write, argue and get better.',
    url: siteUrl,
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#1b1b1e' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Resolved on the server so the first paint already knows who you are.
  const user = await getServerSession();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <Providers initialUser={user}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink"
          >
            Skip to content
          </a>
          <SiteHeader />
          <main id="main" className="pb-20">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
