import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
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
  themeColor: '#2563EB',
};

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
