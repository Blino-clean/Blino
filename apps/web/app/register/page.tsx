'use client';
import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSupabaseClient } from '../../lib/supabase-client';

type Role = 'client' | 'cleaner';

export default function RegisterPageWrapper() {
  return <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" /></div>}><RegisterPage /></Suspense>;
}

function RegisterPage() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = getSupabaseClient();

  const [role, setRole] = useState<Role>('client');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (params.get('role') === 'cleaner') setRole('cleaner');
  }, [params]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) { setError('Imię i nazwisko jest wymagane.'); return; }
    if (password.length < 8) { setError('Hasło musi mieć minimum 8 znaków.'); return; }
    if (password !== confirm) { setError('Hasła nie są identyczne.'); return; }

    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, phone, role },
      },
    });

    setLoading(false);

    if (error) {
      if (error.message.includes('already registered')) {
        setError('Ten e-mail jest już zarejestrowany. Zaloguj się.');
      } else {
        setError(error.message);
      }
      return;
    }

    router.push("/dashboard");
  }

  if (done) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md text-center">
        <div className="text-6xl mb-4">📧</div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Sprawdź e-mail</h2>
        <p className="text-slate-500 mb-6">
          Wysłaliśmy link aktywacyjny na <strong>{email}</strong>.
          Kliknij w link, żeby aktywować konto.
        </p>
        {role === 'cleaner' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-sm text-amber-800 text-left">
            <strong>Jeszcze jeden krok:</strong> po aktywacji konta nasz team zweryfikuje Twój profil
            (zazwyczaj 24h) zanim otrzymasz pierwsze zlecenie.
          </div>
        )}
        <Link href="/login" className="btn-primary inline-block w-auto px-8">
          Przejdź do logowania
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-5xl font-black text-blue-600 tracking-tight">blino</h1>
          <p className="text-slate-500 mt-2 text-sm">Czysto, szybko, pewnie.</p>
        </div>

        <div className="card p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-5">Utwórz konto</h2>

          {/* Role switcher */}
          <div className="flex rounded-xl border border-slate-200 p-1 mb-6 bg-slate-50">
            <button
              type="button"
              onClick={() => setRole('client')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                role === 'client'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              🏠 Szukam sprzątaczki
            </button>
            <button
              type="button"
              onClick={() => setRole('cleaner')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                role === 'cleaner'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              🧹 Chcę sprzątać
            </button>
          </div>

          {/* Cleaner info box */}
          {role === 'cleaner' && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-5">
              <p className="text-sm font-semibold text-green-800 mb-2">Dołącz do zespołu Blino</p>
              <ul className="text-sm text-green-700 space-y-1">
                <li>💰 Zarabiasz <strong>82%</strong> wartości każdego zlecenia</li>
                <li>📅 Sam/a decydujesz o dostępności</li>
                <li>📱 Zlecenia i płatności przez aplikację</li>
              </ul>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Imię i nazwisko
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Jan Kowalski"
                required
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                E-mail
              </label>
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
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Telefon <span className="text-slate-400 font-normal">(opcjonalnie)</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+48 500 000 000"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Hasło
              </label>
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
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Powtórz hasło
              </label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className={`input-field ${confirm && confirm !== password ? 'border-red-300 focus:ring-red-400' : ''}`}
              />
              {confirm && confirm !== password && (
                <p className="text-xs text-red-500 mt-1">Hasła nie są identyczne</p>
              )}
            </div>

            <button type="submit" disabled={loading} className="btn-primary mt-2">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Spinner /> Tworzenie konta...
                </span>
              ) : role === 'client' ? 'Zarejestruj się' : 'Dołącz do zespołu'}
            </button>

            <p className="text-xs text-slate-400 text-center pt-1">
              Rejestrując się akceptujesz{' '}
              <a href="/regulamin" className="underline hover:text-slate-600">Regulamin</a>
              {' '}i{' '}
              <a href="/prywatnosc" className="underline hover:text-slate-600">Politykę prywatności</a>
            </p>
          </form>
        </div>

        <p className="text-center text-sm text-slate-500 mt-6">
          Masz już konto?{' '}
          <Link href="/login" className="text-blue-600 hover:text-blue-700 font-semibold">
            Zaloguj się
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
