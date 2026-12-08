'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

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

  function decline() {
    try { localStorage.setItem('blino_cookies_consent', 'declined'); } catch {}
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 bg-white border-t border-slate-200 shadow-lg">
      <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1 text-sm text-slate-600">
          🍪 Używamy cookies do analizy ruchu i poprawy usług. Więcej w{' '}
          <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] hover:underline font-medium">
            Polityce prywatności
          </Link>.
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={decline}
            className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            Odrzuć
          </button>
          <button
            onClick={accept}
            className="px-4 py-2 text-sm text-white bg-blue-600 rounded-xl hover:bg-[#0c8a6a] font-medium"
          >
            Akceptuję
          </button>
        </div>
      </div>
    </div>
  );
}
