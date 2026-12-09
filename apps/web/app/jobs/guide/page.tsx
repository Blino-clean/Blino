import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '../../../lib/supabase-server';

// Standardy dla sprzątaczek. Zakres usług jest zgodny z checklistami w panelu zleceń (JobsClient).
// WERSJA ROBOCZA: do zatwierdzenia przez właściciela przed startem.

const SECTIONS: { title: string; emoji: string; items: string[] }[] = [
  {
    emoji: '🧹',
    title: 'Standardowe',
    items: [
      'Odkurzanie wszystkich pokoi',
      'Mycie podłóg',
      'Czyszczenie łazienki',
      'Czyszczenie kuchni i zlewu',
      'Wycieranie kurzu z mebli',
      'Mycie luster',
      'Wyniesienie śmieci',
    ],
  },
  {
    emoji: '✨',
    title: 'Głębokie (wszystko ze standardowego, a do tego)',
    items: [
      'Czyszczenie w środku szafek kuchennych',
      'Mycie piekarnika i lodówki w środku',
      'Mycie okien od wewnątrz',
      'Czyszczenie listew i grzejników',
      'Czyszczenie futryn i włączników',
    ],
  },
  {
    emoji: '🏠',
    title: 'Airbnb (między gośćmi)',
    items: [
      'Zmiana pościeli i ręczników',
      'Uzupełnienie środków czystości i papieru',
      'Sprawdzenie braków i uszkodzeń (zgłoś w aplikacji)',
      'Odkurzanie, mycie podłóg i łazienki',
      'Zdjęcie wysprzątanego mieszkania',
    ],
  },
];

const RULES = [
  'Bądź na miejscu punktualnie. Gdy jesteś opóźniona, daj znać klientowi i nam jak najszybciej.',
  'Zacznij zlecenie w aplikacji po wejściu i zakończ po skończeniu pracy. Zaznacz pozycje z checklisty.',
  'Nie przyjmuj płatności od klienta. Wszystkie płatności idą przez blino, więc nie zajmujesz się pieniędzmi.',
  'Znalazłaś uszkodzenie lub coś niepokojącego? Zrób zdjęcie i zgłoś nam to w tym samym dniu.',
  'Szanuj prywatność: nie rób zdjęć rzeczy osobistych klienta i nie zostawiaj mieszkania otwartego.',
  'Klient niezadowolony? Nie dyskutuj, napisz do nas. Wrócimy do sprawy i w razie potrzeby poprawimy sprzątanie.',
];

export default async function GuidePage() {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (profile?.role !== 'cleaner') redirect('/');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-[#13274F] text-white">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="font-bold">Standardy blino</h1>
          <Link href="/jobs" className="text-sm text-white/70 hover:text-white">← Wróć</Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          Wersja robocza. Zakres może się jeszcze zmienić.
        </p>

        {SECTIONS.map(s => (
          <section key={s.title} className="card p-4">
            <h2 className="font-bold text-slate-800 mb-3">{s.emoji} {s.title}</h2>
            <ul className="space-y-1.5">
              {s.items.map(item => (
                <li key={item} className="text-sm text-slate-600 flex gap-2">
                  <span className="text-[#0E9E7A]">✓</span>{item}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="card p-4">
          <h2 className="font-bold text-slate-800 mb-3">📋 Zasady pracy</h2>
          <ol className="space-y-2 list-decimal list-inside">
            {RULES.map(r => <li key={r} className="text-sm text-slate-600">{r}</li>)}
          </ol>
        </section>

        <section className="card p-4">
          <h2 className="font-bold text-slate-800 mb-2">🏅 Poziomy</h2>
          <ul className="text-sm text-slate-600 space-y-1">
            <li>🌱 <strong>Nowa</strong>: start</li>
            <li>✅ <strong>Sprawdzona</strong>: 10 zleceń i średnia ocena min. 4,5</li>
            <li>🏆 <strong>Ekspert</strong>: 50 zleceń i średnia ocena min. 4,8</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
