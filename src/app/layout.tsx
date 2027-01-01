import { FlagValues as FlagValuesScript } from 'flags/react';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getConfig } from '@/lib/config';
import { getFlagValues } from '@/lib/flags';
import { getBaseUrl } from '@/lib/get-base-url';
import { Providers } from './Providers';
import '@umami/react-zen/styles.css';
import './global.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export default async function ({ children }) {
  if (process.env.DISABLE_UI) {
    return (
      <html>
        <body></body>
      </html>
    );
  }

  // Force request-time rendering so config reflects runtime env, not build-time env.
  await connection();

  const config = getConfig();
  const flags = await getFlagValues();

  return (
    <html lang="en" className={`${inter.className} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <link rel="icon" href={`${process.env.basePath || ''}/favicon.ico`} />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href={`${process.env.basePath || ''}/apple-touch-icon.png`}
        />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href={`${process.env.basePath || ''}/favicon-32x32.png`}
        />
        <link
          rel="icon"
          type="image/png"
          sizes="16x16"
          href={`${process.env.basePath || ''}/favicon-16x16.png`}
        />
        <link
          rel="manifest"
          href={`${process.env.basePath || ''}/site.webmanifest`}
          crossOrigin="use-credentials"
        />
        <link
          rel="mask-icon"
          href={`${process.env.basePath || ''}/safari-pinned-tab.svg`}
          color="#5bbad5"
        />
        <meta name="msapplication-TileColor" content="#da532c" />
        <meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#2f2f2f" media="(prefers-color-scheme: dark)" />
        <meta name="robots" content="noindex,nofollow" />
      </head>
      <body>
        <Suspense>
          <Providers config={config} flags={flags}>
            {children}
          </Providers>
        </Suspense>
        <FlagValuesScript values={flags} />
      </body>
    </html>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const headerStore = await headers();

  return {
    metadataBase: getBaseUrl(headerStore),
    title: {
      template: '%s | Umami',
      default: 'Umami',
    },
  };
}
