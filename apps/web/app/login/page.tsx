'use client';
export const dynamic = 'force-dynamic';
import { useState, useEffect } from 'react';
import { Turnstile, TURNSTILE_ENABLED, resetTurnstile } from '../../components/Turnstile';
import Link from 'next/link';
import { BlinoLogo } from '../../components/BlinoLogo';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../lib/supabase-client';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';

export default function LoginPage() {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const { t } = useLang();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [confirmFailed, setConfirmFailed] = useState(false);
  useEffect(() => { setConfirmFailed(new URLSearchParams(window.location.search).get('confirm') === 'failed'); }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (TURNSTILE_ENABLED && !captchaToken) { setError('Potwierdź, że nie jesteś robotem.'); return; }
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(), password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error) {
      resetTurnstile(); setCaptchaToken('');
      setError(/captcha/i.test(error.message) ? 'Weryfikacja nie powiodła się. Spróbuj ponownie.' : t('login_error'));
      setLoading(false);
      return;
    }
    // Dokąd dalej, decyduje middleware: strona z linku (?next=) albo panel zgodny z rolą
    const next = new URLSearchParams(window.location.search).get('next');
    router.push(next && /^\/(?![/\\])/.test(next) ? next : '/');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-[#0E9E7A] transition-colors mb-4">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            Wróć na stronę główną
          </Link>
          <div className="flex justify-center mb-2"><BlinoLogo size="lg" /></div>
          <p className="text-slate-500 mt-1 text-sm">{t('login_subtitle')}</p>
          <div className="mt-3 flex justify-center">
            <LangSwitcher />
          </div>
        </div>
        <div className="card p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-6">{t('login_title')}</h2>
          {confirmFailed && !error && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3 mb-4">{t('confirm_failed')}</div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">
              {error}
            </div>
          )}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('field_email')}</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="jan@kowalski.pl"
                required
                autoComplete="email"
                className="input-field"
              />
            </div>
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-sm font-medium text-slate-700">{t('field_password')}</label>
                <Link href="/forgot-password" className="text-xs text-[#0E9E7A] hover:text-[#0c8a6a] font-medium">
                  {t('forgot_password')}
                </Link>
              </div>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="input-field"
              />
            </div>
            <Turnstile onToken={setCaptchaToken} />

            <button type="submit" disabled={loading} className="btn-primary mt-2">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Spinner /> {t('login_logging')}
                </span>
              ) : t('login_btn')}
            </button>
          </form>
        </div>
        <p className="text-center text-sm text-slate-500 mt-6">
          {t('no_account')}{' '}
          <Link href="/register" className="text-[#0E9E7A] hover:text-[#0c8a6a] font-semibold">
            {t('register_link')}
          </Link>
        </p>
        <p className="text-center text-xs text-slate-400 mt-8">
          {t('cleaner_join')}{' '}
          <Link href="/register?role=cleaner" className="text-slate-500 underline hover:text-slate-700">
            {t('cleaner_join_link')}
          </Link>
        </p>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  );
}
