'use client';
export const dynamic = 'force-dynamic';
export const dynamic = 'force-dynamic';
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../lib/supabase-client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  // Supabase redirects here with #access_token in URL — it auto-sets the session
  useEffect(() => {
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true);
    });
  }, [supabase]);

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password.length < 8) { setError('Hasło musi mieć minimum 8 znaków.'); return; }
    if (password !== confirm) { setError('Hasła nie są identyczne.'); return; }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) { setError('Nie udało się zmienić hasła. Spróbuj ponownie.'); return; }

    router.push('/login?message=password_updated');
  }

  if (!ready) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="text-slate-400 text-sm">Weryfikowanie linku...</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-5xl font-black text-blue-600 tracking-tight">blino</h1>
        </div>

        <div className="card p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-6">Nowe hasło</h2>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Nowe hasło</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="min. 8 znaków"
                required
                autoComplete="new-password"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Powtórz hasło</label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className={`input-field ${confirm && confirm !== password ? 'border-red-300' : ''}`}
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary mt-2">
              {loading ? 'Zapisywanie...' : 'Ustaw nowe hasło'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
