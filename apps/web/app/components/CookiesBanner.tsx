'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

/**
 * CookiesBanner — tylko cookies niezbędne (sesja, bezpieczeństwo).
 * Cookies niezbędne nie wymagają zgody (art. 173 ust. 3 Prawa telekomunikacyjnego).
 * Baner informuje użytkownika zgodnie z wymogami RODO i UŚUDE.
 */
export default function CookiesBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const consent = localStorage.getItem('blino_cookies_consent');
      if (!consent) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  function accept() {
    try { localStorage.setItem('blino_cookies_consent', 'accepted'); } catch {}
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 bg-white border-t border-slate-200 shadow-lg">
      <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1 text-sm text-slate-600">
          🍪 Używamy wyłącznie niezbędnych plików cookies (sesja, bezpieczeństwo). Nie używamy cookies analitycznych ani marketingowych. Więcej w{' '}
          <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] hover:underline font-medium">
            Polityce prywatności
          </Link>.
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={accept}
            className="px-4 py-2 text-sm text-white bg-[#0E9E7A] rounded-xl hover:bg-[#0c8a6a] font-medium"
          >
            Rozumiem
          </button>
        </div>
      </div>
    </div>
  );
}
