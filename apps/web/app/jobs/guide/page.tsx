import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '../../../lib/supabase-server';
import { CHECKLISTS, serviceTitle } from '../../../lib/services';

// Standardy dla sprzątaczek. Zakres usług jest ten sam co lista kontrolna przy zleceniu (lib/services.ts).
// WERSJA ROBOCZA: do zatwierdzenia przez właściciela przed startem.

const SECTIONS = ['standard', 'deep', 'airbnb', 'move_in_out'].map(id => ({ title: serviceTitle(id), items: CHECKLISTS[id] }));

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
          <Link href="/cleaner" className="text-sm text-white/70 hover:text-white">← Wróć</Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          Wersja robocza. Zakres może się jeszcze zmienić.
        </p>

        {SECTIONS.map(s => (
          <section key={s.title} className="card p-4">
            <h2 className="font-bold text-slate-800 mb-3">{s.title}</h2>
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
