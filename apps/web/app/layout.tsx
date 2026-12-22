import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import CookiesBanner from './components/CookiesBanner';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Blino — profesjonalne sprzątanie',
  description: 'Zamów sprzątanie online. Sprawdzone sprzątaczki, elastyczne terminy.',
  icons: {
    icon: [
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-64.png', sizes: '64x64', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = { themeColor: '#13274F' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={inter.variable}>
      <body className="bg-slate-50 text-slate-900 min-h-screen">
        {children}
        <CookiesBanner />
      </body>
    </html>
  );
}
