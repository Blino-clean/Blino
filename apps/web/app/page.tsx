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

const T = {
  pl: {
    tagline: 'Sprzątanie na żądanie',
    headline1: 'Czyste mieszkanie',
    headline2: 'bez stresu.',
    sub: 'Sprawdzone sprzątaczki, elastyczne terminy.',
    login: 'Zaloguj się',
    orderTitle: 'Zamów sprzątanie',
    serviceLabel: 'Rodzaj sprzątania',
    services: ['Standardowe','Gruntowne','Airbnb','Przeprowadzka'],
    dateLabel: 'Data',
    timeLabel: 'Godzina',
    timePlaceholder: 'Wybierz',
    hoursLabel: 'Liczba godzin',
    cityLabel: 'Miasto / dzielnica',
    cityPlaceholder: 'np. Katowice, Śródmieście',
    cta: (p: number) => `Zamów za ${p} zł →`,
    note: 'Płatność po potwierdzeniu · Bezpieczne Przelewy24',
    how: 'Jak to działa?',
    steps: [
      { t: 'Wybierz termin', d: 'Podaj datę, godzinę i ile godzin potrzebujesz.' },
      { t: 'Utwórz konto', d: 'Rejestracja w 30 sekund. Możesz wybrać konkretną sprzątaczkę.' },
      { t: 'Gotowe!', d: 'Sprzątaczka przyjedzie punktualnie. Oceń pracę po zakończeniu.' },
    ],
    stepLabel: 'Krok',
    err: 'Uzupełnij datę, godzinę i miasto.',
    authTitle: (m: string) => `Ostatni krok — ${m === 'register' ? 'utwórz konto' : 'zaloguj się'}`,
    yourOrder: 'Twoje zamówienie',
    newAccount: 'Nowe konto',
    haveAccount: 'Mam już konto',
    nameLabel: 'Imię i nazwisko',
    namePlaceholder: 'Anna Kowalska',
    emailLabel: 'E-mail',
    emailPlaceholder: 'anna@kowalska.pl',
    passLabel: 'Hasło',
    authCta: (m: string) => m === 'register' ? 'Utwórz konto i zamów →' : 'Zaloguj się i zamów →',
    loading: 'Chwila...',
    back: '← Wróć',
    proof: ['4.9/5 średnia ocen sprzątaczek','Weryfikowane specjalistki','Bezpieczna płatność online (Przelewy24)'],
  },
  en: {
    tagline: 'Cleaning on demand',
    headline1: 'Clean home,',
    headline2: 'zero stress.',
    sub: 'Vetted cleaners, flexible scheduling.',
    login: 'Log in',
    orderTitle: 'Book cleaning',
    serviceLabel: 'Service type',
    services: ['Standard','Deep clean','Airbnb','Move-out'],
    dateLabel: 'Date',
    timeLabel: 'Time',
    timePlaceholder: 'Pick time',
    hoursLabel: 'Hours',
    cityLabel: 'City / district',
    cityPlaceholder: 'e.g. Katowice, Centre',
    cta: (p: number) => `Book for ${p} zł →`,
    note: 'Payment on confirmation · Secure Przelewy24',
    how: 'How it works',
    steps: [
      { t: 'Pick a slot', d: 'Choose date, time and how many hours you need.' },
      { t: 'Create account', d: 'Sign up in 30 seconds. Pick your preferred cleaner.' },
      { t: 'Done!', d: 'Your cleaner arrives on time. Rate the job after.' },
    ],
    stepLabel: 'Step',
    err: 'Please fill in date, time and city.',
    authTitle: (m: string) => `Last step — ${m === 'register' ? 'create account' : 'log in'}`,
    yourOrder: 'Your order',
    newAccount: 'New account',
    haveAccount: 'I have an account',
    nameLabel: 'Full name',
    namePlaceholder: 'Jane Smith',
    emailLabel: 'E-mail',
    emailPlaceholder: 'jane@example.com',
    passLabel: 'Password',
    authCta: (m: string) => m === 'register' ? 'Create account & book →' : 'Log in & book →',
    loading: 'Just a sec...',
    back: '← Back',
    proof: ['4.9/5 average cleaner rating','Verified professionals','Secure online payment (Przelewy24)'],
  },
  ua: {
    tagline: 'Прибирання на вимогу',
    headline1: 'Чиста квартира',
    headline2: 'без зайвого клопоту.',
    sub: 'Перевірені прибиральниці, зручний графік.',
    login: 'Увійти',
    orderTitle: 'Замовити прибирання',
    serviceLabel: 'Тип прибирання',
    services: ['Стандартне','Генеральне','Airbnb','Після переїзду'],
    dateLabel: 'Дата',
    timeLabel: 'Час',
    timePlaceholder: 'Оберіть',
    hoursLabel: 'Кількість годин',
    cityLabel: 'Місто / район',
    cityPlaceholder: 'напр. Катовіце, центр',
    cta: (p: number) => `Замовити за ${p} zł →`,
    note: 'Оплата після підтвердження · Безпечно через Przelewy24',
    how: 'Як це працює?',
    steps: [
      { t: 'Оберіть термін', d: 'Вкажіть дату, час і скільки годин потрібно.' },
      { t: 'Створіть акаунт', d: 'Реєстрація за 30 секунд. Можна обрати конкретну прибиральницю.' },
      { t: 'Готово!', d: 'Прибиральниця приїде вчасно. Оцініть роботу після завершення.' },
    ],
    stepLabel: 'Крок',
    err: 'Заповніть дату, час і місто.',
    authTitle: (m: string) => `Останній крок — ${m === 'register' ? 'створіть акаунт' : 'увійдіть'}`,
    yourOrder: 'Ваше замовлення',
    newAccount: 'Новий акаунт',
    haveAccount: 'У мене є акаунт',
    nameLabel: "Ім'я та прізвище",
    namePlaceholder: 'Олена Іваненко',
    emailLabel: 'E-mail',
    emailPlaceholder: 'olena@example.com',
    passLabel: 'Пароль',
    authCta: (m: string) => m === 'register' ? 'Створити акаунт і замовити →' : 'Увійти і замовити →',
    loading: 'Зачекайте...',
    back: '← Назад',
    proof: ['4.9/5 середня оцінка прибиральниць','Перевірені фахівці','Безпечна оплата онлайн (Przelewy24)'],
  },
} as const;

const BlinoLogo = ({ light = false }: { light?: boolean }) => (
  <svg viewBox="0 0 280 72" width="196" height="51" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="56" height="56" rx="14" fill="#13274F"/>
    <rect x="11" y="8" width="11" height="40" rx="3.5" fill="#FFFFFF"/>
    <path d="M22 8 Q42 8 42 19 Q42 28 22 28 Z" fill="#FFFFFF"/>
    <path d="M22 28 Q44 28 44 39 Q44 48 22 48 Z" fill="#0E9E7A"/>
    <text x="66" y="39"
          font-family="system-ui,-apple-system,Helvetica Neue,Arial,sans-serif"
          font-size="30" font-weight="600" letter-spacing="-0.5"
          fill={light ? "#FFFFFF" : "#13274F"}>blino</text>
  </svg>
);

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
  const [lang, setLang] = useState<'pl'|'en'|'ua'>('pl');

  const price = hours * RATE;

  const services = [
    { id: 'standard', emoji: '🧹', label: 'Standardowe' },
    { id: 'deep',     emoji: '✨', label: 'Gruntowne' },
    { id: 'airbnb',   emoji: '🏠', label: 'Airbnb' },
    { id: 'move',     emoji: '📦', label: 'Przeprowadzka' },
  ];

  const timeSlots = ['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];

  function handleBook() {
    if (!date || !time || !city) { setError(T[lang].err); return; }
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

  const t = T[lang];
  const LANGS: { code: 'pl'|'en'|'ua'; label: string; flag: string }[] = [
    { code: 'pl', label: 'PL', flag: '🇵🇱' },
    { code: 'en', label: 'EN', flag: '🇬🇧' },
    { code: 'ua', label: 'UA', flag: '🇺🇦' },
  ];
  const LangBar = () => (
    <div className="flex items-center gap-1">
      {LANGS.map(l => (
        <button
          key={l.code}
          onClick={() => setLang(l.code)}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-all ${
            lang === l.code
              ? 'bg-[#0E9E7A] text-white'
              : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <span>{l.flag}</span> {l.label}
        </button>
      ))}
    </div>
  );

  if (bookStep === 'auth') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="flex justify-between items-center mb-6">
          <button onClick={() => setBookStep('form')} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1">
            {t.back}
          </button>
          <LangBar />
        </div>

          {/* Podsumowanie zamówienia */}
          <div className="bg-[#EDF6FF] border border-[#EDF6FF] rounded-2xl p-4 mb-6 text-sm">
            <div className="font-semibold text-[#13274F] mb-2">{t.yourOrder}</div>
            <div className="flex justify-between text-slate-700">
              <span>{date} o {time} · {hours}h · {t.services[services.findIndex(sv=>sv.id===service)]}</span>
              <span className="font-bold text-[#0E9E7A]">{price} zł</span>
            </div>
            <div className="text-slate-500 mt-1">{city}</div>
          </div>

          <div className="text-center mb-6">
            <div className="flex justify-center mb-1"><BlinoLogo /></div>
            <p className="text-slate-500 text-sm">{t.authTitle(authMode)}</p>
          </div>

          <div className="card p-7">
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => setAuthMode('register')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='register' ? 'bg-[#0E9E7A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Nowe konto
              </button>
              <button
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='login' ? 'bg-[#0E9E7A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Mam już konto
              </button>
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.nameLabel}</label>
                  <input
                    type="text" value={name} onChange={e => setName(e.target.value)}
                    placeholder={t.namePlaceholder} required className="input-field"
                    autoComplete="name"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.emailLabel}</label>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder} required className="input-field"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.passLabel}</label>
                <input
                  type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" required minLength={6} className="input-field"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary mt-2">
                {loading ? t.loading : t.authCta(authMode)}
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
          <BlinoLogo />
          <div className="flex items-center gap-4">
            <LangBar />
            <Link href="/login" className="text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors">
              {t.login}
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO + FORMULARZ */}
      <section className="max-w-5xl mx-auto px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* Lewa — copy */}
          <div className="pt-4">
            <div className="inline-flex items-center gap-2 bg-[#EDF6FF] text-[#13274F] text-sm font-medium px-4 py-1.5 rounded-full mb-6">
              <span className="w-2 h-2 bg-[#0E9E7A] rounded-full" />
              {t.tagline}
            </div>
            <h1 className="text-5xl font-black text-slate-900 leading-tight tracking-tight mb-5">
              {t.headline1}<br />
              <span className="text-[#0E9E7A]">{t.headline2}</span>
            </h1>
            <p className="text-lg text-slate-500 mb-8 leading-relaxed">
              {t.sub}<br />
              <strong className="text-slate-700">{RATE} zł/h</strong> · bez ukrytych kosztów.
            </p>

            {/* Social proof */}
            <div className="flex flex-col gap-3">
              {(['⭐','✅','🔒'] as const).map((icon, i) => (
                <div key={i} className="flex items-center gap-3 text-sm text-slate-600">
                  <span className="text-lg">{icon}</span>
                  {t.proof[i]}
                </div>
              ))}
            </div>
          </div>

          {/* Prawa — FORMULARZ */}
          <div className="card p-7 shadow-xl shadow-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-5">{t.orderTitle}</h2>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            {/* Typ sprzątania */}
            <div className="mb-5">
              <label className="block text-sm font-medium text-slate-700 mb-2">{t.serviceLabel}</label>
              <div className="grid grid-cols-2 gap-2">
                {services.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setService(s.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                      service === s.id
                        ? 'border-[#0E9E7A] bg-[#EDF6FF] text-[#13274F] ring-1 ring-[#0E9E7A]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{s.emoji}</span> {t.services[services.findIndex(sv=>sv.id===s.id)]}
                  </button>
                ))}
              </div>
            </div>

            {/* Data i godzina */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.dateLabel}</label>
                <input
                  type="date"
                  value={date}
                  min={MIN_DATE()}
                  onChange={e => setDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.timeLabel}</label>
                <select value={time} onChange={e => setTime(e.target.value)} className="input-field">
                  <option value="">{t.timePlaceholder}</option>
                  {timeSlots.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            {/* Liczba godzin */}
            <div className="mb-5">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-700">{t.hoursLabel}</label>
                <span className="text-sm font-bold text-[#0E9E7A]">{price} zł</span>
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
                      hours === h ? 'bg-[#0E9E7A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >{h}h</button>
                ))}
              </div>
            </div>

            {/* Miasto */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.cityLabel}</label>
              <input
                type="text"
                value={city}
                onChange={e => setCity(e.target.value)}
                placeholder={t.cityPlaceholder}
                className="input-field"
              />
            </div>

            {/* CTA */}
            <button onClick={handleBook} className="btn-primary text-base">
              {t.cta(price)}
            </button>
            <p className="text-center text-xs text-slate-400 mt-3">{t.note}</p>
          </div>
        </div>
      </section>

      {/* JAK TO DZIAŁA — skrócona wersja */}
      <section className="bg-slate-50 py-16">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-2xl font-black text-slate-900 text-center mb-10">{t.how}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {(['📅','👤','✨'] as const).map((icon, i) => (
              <div key={i} className="text-center">
                <div className="w-12 h-12 bg-[#EDF6FF] rounded-2xl flex items-center justify-center mx-auto mb-3 text-2xl">{icon}</div>
                <div className="text-xs font-bold text-[#0E9E7A] uppercase tracking-wider mb-1">{t.stepLabel} {i+1}</div>
                <h3 className="font-bold text-slate-900 mb-1">{t.steps[i].t}</h3>
                <p className="text-slate-500 text-sm">{t.steps[i].d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-100 py-8">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-400">
          <BlinoLogo />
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
