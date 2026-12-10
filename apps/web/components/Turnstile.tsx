'use client';
import { useEffect, useRef } from 'react';

// Widżet Cloudflare Turnstile. Gdy nie ma klucza (NEXT_PUBLIC_TURNSTILE_SITE_KEY), nic nie pokazuje.
export const TURNSTILE_ENABLED = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function resetTurnstile() {
  try { (window as any).turnstile?.reset(); } catch {}
}

export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey) return;
    const w = window as any;
    const render = () => {
      if (!ref.current || !w.turnstile || ref.current.childElementCount) return;
      w.turnstile.render(ref.current, {
        sitekey: siteKey,
        language: 'pl',
        callback: (tok: string) => onToken(tok),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      });
    };
    if (w.turnstile) { render(); return; }
    let sc = document.getElementById('cf-turnstile-script') as HTMLScriptElement | null;
    if (!sc) {
      sc = document.createElement('script');
      sc.id = 'cf-turnstile-script';
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true;
      document.head.appendChild(sc);
    }
    sc.addEventListener('load', render);
    return () => sc?.removeEventListener('load', render);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey]);

  if (!siteKey) return null;
  return <div ref={ref} className="flex justify-center" />;
}
