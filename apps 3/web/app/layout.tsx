import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'blino — profesjonalne sprzątanie',
  description: 'Zamów sprzątanie online. Sprawdzone sprzątaczki, elastyczne terminy.',
  themeColor: '#2563EB',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body className="bg-slate-50 text-slate-900 min-h-screen">
        {children}
      </body>
    </html>
  );
}
