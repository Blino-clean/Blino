import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import CookiesBanner from './components/CookiesBanner';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'blino — profesjonalne sprzątanie',
  description: 'Zamów sprzątanie online. Sprawdzone sprzątaczki, elastyczne terminy.',
  themeColor: '#13274F',
  icons: {
    icon: [
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-64.png', sizes: '64x64', type: 'image/png' },
    ],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={inter.variable}>
      <head>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-PNMEC5D65Q"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-PNMEC5D65Q');
        `}</Script>
      </head>
      <body className="bg-slate-50 text-slate-900 min-h-screen">
        {children}
        <CookiesBanner />
      </body>
    </html>
  );
}
