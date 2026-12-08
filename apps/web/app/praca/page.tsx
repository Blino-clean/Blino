// @ts-nocheck
'use client';
export const dynamic = 'force-dynamic';
import { useState } from 'react';
import Link from 'next/link';
import { getSupabaseClient } from '../../lib/supabase-client';

const CITIES = ['Warszawa', 'Katowice', 'Kraków', 'Wrocław', 'Poznań', 'Gdańsk', 'Łódź', 'Inne'];
const EXPERIENCE = [
  { id: 'none', label: 'Brak doświadczenia' },
  { id: 'less1', label: 'Mniej niż rok' },
  { id: '1to3', label: '1–3 lata' },
  { id: 'more3', label: 'Powyżej 3 lat' },
];
const AVAILABILITY = [
  { id: 'full', label: 'Pełny etat' },
  { id: 'part', label: 'Część etatu' },
  { id: 'weekends', label: 'Tylko weekendy' },
  { id: 'flexible', label: 'Elastycznie' },
];

export default function JobsPage() {
  const supabase = getSupabaseClient();

  const [step, setStep] = useState<'form' | 'success'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    city: '',
    experience: '',
    availability: '',
    has_own_supplies: false,
    has_driving_license: false,
    message: '',
  });

  function set(field: string, value: any) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!form.full_name || !form.phone || !form.city || !form.experience || !form.availability) {
      setError('Wypełnij wszystkie wymagane pola.');
      return;
    }

    setLoading(true);
    const { error: err } = await supabase.from('cleaner_applications').insert({
      full_name: form.full_name,
      phone: form.phone,
      email: form.email || null,
      city: form.city,
      experience: form.experience,
      availability: form.availability,
      has_own_supplies: form.has_own_supplies,
      has_driving_license: form.has_driving_license,
      message: form.message || null,
      status: 'new',
    });
    setLoading(false);

    if (err) {
      setError('Coś poszło nie tak. Spróbuj ponownie.');
      return;
    }
    setStep('success');
  }

  if (step === 'success') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center">
          <div className="text-6xl mb-6">🎉</div>
          <h1 className="text-2xl font-bold text-slate-800 mb-3">Dziękujemy za zgłoszenie!</h1>
          <p className="text-slate-500 mb-8">
            Odezwiemy się do Ciebie w ciągu 2–3 dni roboczych.
            Możesz też napisać do nas bezpośrednio na kontakt@blino.pl
          </p>
          <Link href="/" className="btn-primary inline-block w-auto px-8">
            Wróć na stronę główną
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/" className="text-slate-400 hover:text-slate-600">←</Link>
          <span className="font-bold text-slate-800">Praca w blino</span>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 py-8">
        {/* Hero */}
        <div className="bg-[#13274F] rounded-2xl p-6 mb-8 text-white">
          <div className="text-4xl mb-3">🧹</div>
          <h1 className="text-2xl font-bold mb-2">Dołącz do zespołu blino</h1>
          <p className="text-white/70 text-sm leading-relaxed">
            Elastyczne godziny, stałe zlecenia, terminowe wypłaty.
            Dołącz do naszego zespołu i zarabiaj na swoich zasadach.
          </p>
          <div className="grid grid-cols-3 gap-3 mt-5">
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-xl font-bold">65 zł</p>
              <p className="text-xs text-white/60">za godzinę</p>
            </div>
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-xl font-bold">Flex</p>
              <p className="text-xs text-white/60">grafik</p>
            </div>
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-xl font-bold">UoZ</p>
              <p className="text-xs text-white/60">umowa</p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
              {error}
            </div>
          )}

          <div className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Dane kontaktowe</h2>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Imię i nazwisko <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.full_name}
                onChange={e => set('full_name', e.target.value)}
                placeholder="Anna Kowalska"
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Numer telefonu <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={e => set('phone', e.target.value)}
                placeholder="+48 123 456 789"
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                E-mail (opcjonalnie)
              </label>
              <input
                type="email"
                value={form.email}
                onChange={e => set('email', e.target.value)}
                placeholder="anna@example.com"
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A]"
              />
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Miasto <span className="text-red-500">*</span></h2>
            <div className="grid grid-cols-2 gap-2">
              {CITIES.map(c => (
                <button
                  type="button"
                  key={c}
                  onClick={() => set('city', c)}
                  className={`py-2.5 px-4 rounded-xl text-sm font-medium border transition-all text-left ${
                    form.city === c
                      ? 'bg-blue-600 border-[#0E9E7A] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0E9E7A]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Doświadczenie <span className="text-red-500">*</span></h2>
            <div className="space-y-2">
              {EXPERIENCE.map(e => (
                <button
                  type="button"
                  key={e.id}
                  onClick={() => set('experience', e.id)}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium border transition-all text-left ${
                    form.experience === e.id
                      ? 'bg-blue-600 border-[#0E9E7A] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0E9E7A]'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Dostępność <span className="text-red-500">*</span></h2>
            <div className="grid grid-cols-2 gap-2">
              {AVAILABILITY.map(a => (
                <button
                  type="button"
                  key={a.id}
                  onClick={() => set('availability', a.id)}
                  className={`py-2.5 px-4 rounded-xl text-sm font-medium border transition-all text-left ${
                    form.availability === a.id
                      ? 'bg-blue-600 border-[#0E9E7A] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0E9E7A]'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h2 className="font-semibold text-slate-800">Dodatkowe informacje</h2>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.has_own_supplies}
                onChange={e => set('has_own_supplies', e.target.checked)}
                className="w-4 h-4 rounded accent-[#0E9E7A]"
              />
              <span className="text-sm text-slate-700">Mam własne środki czystości i sprzęt</span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.has_driving_license}
                onChange={e => set('has_driving_license', e.target.checked)}
                className="w-4 h-4 rounded accent-[#0E9E7A]"
              />
              <span className="text-sm text-slate-700">Posiadam prawo jazdy kat. B</span>
            </label>

            <div className="pt-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Coś od siebie (opcjonalnie)
              </label>
              <textarea
                value={form.message}
                onChange={e => set('message', e.target.value)}
                placeholder="Napisz coś o sobie, swoim doświadczeniu lub pytania..."
                rows={3}
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A] resize-none"
              />
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center px-2">
            Wysyłając formularz zgadzasz się na przetwarzanie danych osobowych w celu rekrutacji.
            Więcej w{' '}
            <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] hover:underline">
              Polityce prywatności
            </Link>.
          </p>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? 'Wysyłanie...' : 'Wyślij zgłoszenie →'}
          </button>
        </form>
      </div>
    </div>
  );
}
