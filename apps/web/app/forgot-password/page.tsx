'use client';

import { useState } from 'react';
import { Turnstile, TURNSTILE_ENABLED, resetTurnstile } from '../../components/Turnstile';
import { createBrowserClient } from '@supabase/ssr';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';

export default function ForgotPasswordPage() {
  const { t } = useLang();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [sent, setSent] = useState(false);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (TURNSTILE_ENABLED && !captchaToken) { setError('Potwierdź, że nie jesteś robotem.'); return; }
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });
    resetTurnstile(); setCaptchaToken('');
    setLoading(false);
    if (error) {
      setError(t('forgot_error'));
    } else {
      setSent(true);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-between mb-4">
          <a href="/login" className="text-slate-400 hover:text-slate-600 text-xl">←</a>
          <LangSwitcher />
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {sent ? (
            <div className="text-center">
              <div className="text-4xl mb-4">📬</div>
              <h1 className="text-xl font-bold text-gray-900 mb-2">{t('forgot_sent_title')}</h1>
              <p className="text-sm text-gray-500">
                {t('forgot_sent_sub1')}{' '}
                <span className="font-medium text-gray-700">{email}</span>{' '}
                {t('forgot_sent_sub2')}
              </p>
              <a
                href="/login"
                className="mt-6 block text-sm text-[#0E9E7A] hover:underline"
              >
                {t('forgot_back')}
              </a>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold text-gray-900 mb-1">{t('forgot_title')}</h1>
              <p className="text-sm text-gray-500 mb-6">{t('forgot_subtitle')}</p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="E-mail"
                  required
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A]"
                />

                {error && (
                  <p className="text-sm text-red-600">{error}</p>
                )}

                <Turnstile onToken={setCaptchaToken} />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gray-900 text-white py-3 rounded-xl font-semibold text-sm hover:bg-gray-700 transition disabled:opacity-50"
                >
                  {loading ? t('forgot_sending') : t('forgot_send')}
                </button>
              </form>

              <a
                href="/login"
                className="mt-4 block text-center text-sm text-gray-500 hover:text-gray-700"
              >
                {t('forgot_back')}
              </a>
            </>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">{t('forgot_slogan')}</p>
      </div>
    </div>
  );
}
