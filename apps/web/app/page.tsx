'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../lib/supabase-client';

const RATE = 65;
const MIN_DATE = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
};

type BookStep = 'form' | 'auth' | 'done';

export default function LandingPage() {
  const router = useRouter();
  const supabase = getSupabaseClient();

  // Formularz rezerwacji
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [hours, setHours] = useState(2);
  const [service, setService] = useState('standard');
  const [city, setCity] = useState('');

  // Auth
  const [bookStep, setBookStep] = useState<BookStep>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const price = hours * RATE;

  const services = [
    { id: 'standard', emoji: '🧹', label: 'Standardowe' },
    { id: 'deep',     emoji: '✨', label: 'Gruntowne' },
    { id: 'airbnb',   emoji: '🏠', label: 'Airbnb' },
    { id: 'move',     emoji: '📦', label: 'Przeprowadzka' },
  ];

  const timeSlots = ['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];

  function handleBook() {
    if (!date || !time || !city) { setError('Uzupełnij datę, godzinę i miasto.'); return; }
    setError('');
    setBookStep('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Zapisz dane rezerwacji w sessionStorage żeby przekazać po logowaniu
    sessionStorage.setItem('pending_booking', JSON.stringify({ date, time, hours, service, city }));

    if (authMode === 'register') {
      const { error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, role: 'client' } },
      });
      if (signUpErr) { setError(signUpErr.message); setLoading(false); return; }
    } else {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) { setError('Nieprawidłowy e-mail lub hasło.'); setLoading(false); return; }
    }

    router.push('/booking/new');
  }

  if (bookStep === 'auth') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md">
          <button onClick={() => setBookStep('form')} className="text-sm text-slate-500 hover:text-slate-700 mb-6 flex items-center gap-1">
            ← Wróć
          </button>

          {/* Podsumowanie zamówienia */}
          <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 mb-6 text-sm">
            <div className="font-semibold text-blue-800 mb-2">Twoje zamówienie</div>
            <div className="flex justify-between text-slate-700">
              <span>{date} o {time} · {hours}h · {services.find(s=>s.id===service)?.label}</span>
              <span className="font-bold text-blue-700">{price} zł</span>
            </div>
            <div className="text-slate-500 mt-1">{city}</div>
          </div>

          <div className="text-center mb-6">
            <h1 className="text-5xl font-black text-blue-600 tracking-tight mb-1">blino</h1>
            <p className="text-slate-500 text-sm">Ostatni krok — {authMode === 'register' ? 'utwórz konto' : 'zaloguj się'}</p>
          </div>

          <div className="card p-7">
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => setAuthMode('register')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='register' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Nowe konto
              </button>
              <button
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='login' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Mam już konto
              </button>
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Imię i nazwisko</label>
                  <input
                    type="text" value={name} onChange={e => setName(e.target.value)}
                    placeholder="Anna Kowalska" required className="input-field"
                    autoComplete="name"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">E-mail</label>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="anna@kowalska.pl" required className="input-field"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Hasło</label>
                <input
                  type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" required minLength={6} className="input-field"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary mt-2">
                {loading ? 'Chwila...' : authMode === 'register' ? 'Utwórz konto i zamów →' : 'Zaloguj się i zamów →'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      {/* NAV */}
      <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-sm border-b border-slate-100">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-2xl font-black text-blue-600 tracking-tight">blino</span>
          <Link href="/login" className="text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors">
            Zaloguj się
          </Link>
        </div>
      </nav>

      {/* HERO + FORMULARZ */}
      <section className="max-w-5xl mx-auto px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* Lewa — copy */}
          <div className="pt-4">
            <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 text-sm font-medium px-4 py-1.5 rounded-full mb-6">
              <span className="w-2 h-2 bg-blue-600 rounded-full" />
              Katowice i okolice
            </div>
            <h1 className="text-5xl font-black text-slate-900 leading-tight tracking-tight mb-5">
              Czyste mieszkanie<br />
              <span className="text-blue-600">bez stresu.</span>
            </h1>
            <p className="text-lg text-slate-500 mb-8 leading-relaxed">
              Sprawdzone sprzątaczki, elastyczne terminy.<br />
              <strong className="text-slate-700">110 zł/h</strong> · bez ukrytych kosztów.
            </p>

            {/* Social proof */}
            <div className="flex flex-col gap-3">
              {[
                { icon: '⭐', text: '4.9/5 średnia ocen sprzątaczek' },
                { icon: '✅', text: 'Weryfikowane specjalistki' },
                { icon: '🔒', text: 'Bezpieczna płatność online (Przelewy24)' },
              ].map(item => (
                <div key={item.text} className="flex items-center gap-3 text-sm text-slate-600">
                  <span className="text-lg">{item.icon}</span>
                  {item.text}
                </div>
              ))}
            </div>
          </div>

          {/* Prawa — FORMULARZ */}
          <div className="card p-7 shadow-xl shadow-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-5">Zamów sprzątanie</h2>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            {/* Typ sprzątania */}
            <div className="mb-5">
              <label className="block text-sm font-medium text-slate-700 mb-2">Rodzaj sprzątania</label>
              <div className="grid grid-cols-2 gap-2">
                {services.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setService(s.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                      service === s.id
                        ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{s.emoji}</span> {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Data i godzina */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Data</label>
                <input
                  type="date"
                  value={date}
                  min={MIN_DATE()}
                  onChange={e => setDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Godzina</label>
                <select value={time} onChange={e => setTime(e.target.value)} className="input-field">
                  <option value="">Wybierz</option>
                  {timeSlots.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            {/* Liczba godzin */}
            <div className="mb-5">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-700">Liczba godzin</label>
                <span className="text-sm font-bold text-blue-600">{price} zł</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setHours(h => Math.max(1, h-1))}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 transition-colors flex items-center justify-center text-xl"
                >−</button>
                <div className="flex-1 text-center">
                  <span className="text-3xl font-black text-slate-900">{hours}</span>
                  <span className="text-slate-500 text-sm ml-1">godz.</span>
                </div>
                <button
                  onClick={() => setHours(h => Math.min(8, h+1))}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 transition-colors flex items-center justify-center text-xl"
                >+</button>
              </div>
              <div className="mt-2 flex gap-2">
                {[2,3,4,6].map(h => (
                  <button
                    key={h}
                    onClick={() => setHours(h)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      hours === h ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >{h}h</button>
                ))}
              </div>
            </div>

            {/* Miasto */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Miasto / dzielnica</label>
              <input
                type="text"
                value={city}
                onChange={e => setCity(e.target.value)}
                placeholder="np. Katowice, Śródmieście"
                className="input-field"
              />
            </div>

            {/* CTA */}
            <button onClick={handleBook} className="btn-primary text-base">
              Zamów za {price} zł →
            </button>
            <p className="text-center text-xs text-slate-400 mt-3">Płatność po potwierdzeniu · Bezpieczne Przelewy24</p>
          </div>
        </div>
      </section>

      {/* JAK TO DZIAŁA — skrócona wersja */}
      <section className="bg-slate-50 py-16">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-2xl font-black text-slate-900 text-center mb-10">Jak to działa?</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { n: '1', icon: '📅', t: 'Wybierz termin', d: 'Podaj datę, godzinę i ile godzin potrzebujesz.' },
              { n: '2', icon: '👤', t: 'Utwórz konto', d: 'Rejestracja w 30 sekund. Możesz wybrać konkretną sprzątaczkę.' },
              { n: '3', icon: '✨', t: 'Gotowe!', d: 'Sprzątaczka przyjedzie punktualnie. Oceń pracę po zakończeniu.' },
            ].map(s => (
              <div key={s.n} className="text-center">
                <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-3 text-2xl">{s.icon}</div>
                <div className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">Krok {s.n}</div>
                <h3 className="font-bold text-slate-900 mb-1">{s.t}</h3>
                <p className="text-slate-500 text-sm">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-100 py-8">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-400">
          <span className="font-black text-blue-600 text-lg">blino</span>
          <div className="flex items-center gap-6">
            <Link href="/regulamin" className="hover:text-slate-600 transition-colors">Regulamin</Link>
            <Link href="/polityka-prywatnosci" className="hover:text-slate-600 transition-colors">Polityka prywatności</Link>
          </div>
          <span>© 2024 blino</span>
        </div>
      </footer>
    </main>
  );
}
