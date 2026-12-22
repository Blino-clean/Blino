import Link from 'next/link';

export const metadata = {
  title: 'Blino — Prywatność',
  description: 'Polityka prywatności i ochrony danych osobowych blino.',
};

const sections = [
  { id: 'p1', title: '§1. Administrator danych' },
  { id: 'p2', title: '§2. Jakie dane zbieramy' },
  { id: 'p3', title: '§3. Cel i podstawa przetwarzania' },
  { id: 'p4', title: '§4. Przekazywanie danych' },
  { id: 'p5', title: '§5. Okres przechowywania' },
  { id: 'p6', title: '§6. Twoje prawa' },
  { id: 'p7', title: '§7. Pliki cookies' },
  { id: 'p8', title: '§8. Bezpieczeństwo' },
  { id: 'p9', title: '§9. Zmiany polityki' },
];

export default function PolitykaPrywatnosci() {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-[#13274F] text-white">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center gap-4">
          <Link href="/" className="text-white/60 hover:text-white transition-colors text-sm flex items-center gap-1.5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            Wróć
          </Link>
          <span className="text-white/30">|</span>
          <span className="font-bold text-white">Polityka prywatności</span>
        </div>
      </header>

      {/* Hero band */}
      <div className="bg-[#13274F] pb-8 pt-2">
        <div className="max-w-5xl mx-auto px-6">
          <h1 className="text-2xl font-black text-white mb-1">Polityka prywatności blino</h1>
          <p className="text-white/50 text-sm">Obowiązuje od: 1 stycznia 2025 r. · RODO / GDPR</p>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-10">

          {/* Sidebar TOC */}
          <aside className="hidden lg:block">
            <div className="sticky top-6">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Spis treści</p>
              <nav className="flex flex-col gap-1">
                {sections.map(s => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="text-sm text-slate-500 hover:text-[#0E9E7A] hover:translate-x-1 transition-all py-0.5 leading-snug"
                  >
                    {s.title}
                  </a>
                ))}
              </nav>

              <div className="mt-6 p-4 bg-[#EDF6FF] rounded-xl border border-[#0E9E7A]/20 text-xs text-slate-500 leading-relaxed">
                <div className="font-semibold text-[#13274F] mb-1">Pytania o dane?</div>
                <a href="mailto:kontakt@blino.pl" className="text-[#0E9E7A] hover:underline">kontakt@blino.pl</a>
              </div>
            </div>
          </aside>

          {/* Content */}
          <article className="space-y-6">

            <section id="p1" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">1</span>
                Administrator danych
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Administratorem Twoich danych osobowych jest firma <strong className="text-slate-800">blino</strong> z siedzibą w Polsce.<br/>
                Kontakt w sprawach ochrony danych: <a href="mailto:kontakt@blino.pl" className="text-[#0E9E7A] hover:underline font-medium">kontakt@blino.pl</a>
              </p>
            </section>

            <section id="p2" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">2</span>
                Jakie dane zbieramy
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { icon: '👤', label: 'Dane rejestracyjne', desc: 'Imię, nazwisko, adres e-mail, numer telefonu' },
                  { icon: '📍', label: 'Dane adresowe', desc: 'Adres usługi (ulica, miasto, piętro, uwagi dostępu)' },
                  { icon: '💳', label: 'Dane transakcyjne', desc: 'Historia zamówień i płatności' },
                  { icon: '🌐', label: 'Dane techniczne', desc: 'Adres IP, rodzaj przeglądarki, pliki cookies' },
                ].map(item => (
                  <div key={item.label} className="flex gap-3 p-3 bg-slate-50 rounded-xl">
                    <span className="text-lg shrink-0">{item.icon}</span>
                    <div>
                      <div className="text-xs font-semibold text-[#13274F] mb-0.5">{item.label}</div>
                      <div className="text-xs text-slate-500 leading-relaxed">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section id="p3" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">3</span>
                Cel i podstawa przetwarzania
              </h2>
              <div className="space-y-3">
                {[
                  { base: 'art. 6 ust. 1 lit. b RODO', label: 'Realizacja umowy', desc: 'Obsługa rezerwacji i płatności' },
                  { base: 'art. 6 ust. 1 lit. c RODO', label: 'Obowiązki prawne', desc: 'Wystawianie faktur, przechowywanie dokumentacji' },
                  { base: 'art. 6 ust. 1 lit. f RODO', label: 'Uzasadniony interes', desc: 'Bezpieczeństwo, komunikacja z klientem, poprawa usług' },
                  { base: 'art. 6 ust. 1 lit. a RODO', label: 'Zgoda', desc: 'Marketing, newslettery — możesz ją wycofać w każdej chwili' },
                ].map(item => (
                  <div key={item.label} className="flex gap-3 items-start">
                    <span className="text-xs bg-slate-100 text-slate-500 font-mono px-2 py-1 rounded shrink-0 mt-0.5">{item.base}</span>
                    <div>
                      <div className="text-sm font-semibold text-slate-700">{item.label}</div>
                      <div className="text-xs text-slate-500">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section id="p4" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">4</span>
                Przekazywanie danych
              </h2>
              <ul className="space-y-2 text-sm text-slate-600">
                {[
                  ['Zespołowi sprzątającemu', 'Tylko dane niezbędne do realizacji usługi (imię, adres, telefon)'],
                  ['Operatorom płatności', 'Przelewy24 (Polska)'],
                  ['Dostawcom infrastruktury', 'Supabase, Vercel — serwery w UE lub objęte odpowiednimi zabezpieczeniami'],
                  ['Dostawcom komunikacji', 'Operatorzy SMS i e-mail'],
                ].map(([who, what]) => (
                  <li key={who} className="flex gap-3">
                    <span className="text-[#0E9E7A] shrink-0">→</span>
                    <span><strong className="text-slate-700">{who}</strong> — {what}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-slate-400 bg-slate-50 rounded-xl px-4 py-2">Nie sprzedajemy danych osobowych podmiotom trzecim.</p>
            </section>

            <section id="p5" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">5</span>
                Okres przechowywania
              </h2>
              <div className="space-y-2 text-sm">
                {[
                  ['Dane konta', 'Czas trwania umowy + 3 lata po jej zakończeniu'],
                  ['Dane transakcyjne', '5 lat (wymogi podatkowe)'],
                  ['Dane marketingowe', 'Do wycofania zgody'],
                ].map(([type, period]) => (
                  <div key={type} className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0">
                    <span className="text-slate-700 font-medium">{type}</span>
                    <span className="text-slate-500 text-xs">{period}</span>
                  </div>
                ))}
              </div>
            </section>

            <section id="p6" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">6</span>
                Twoje prawa
              </h2>
              <div className="grid sm:grid-cols-2 gap-2">
                {[
                  'Dostęp do swoich danych',
                  'Sprostowanie nieprawidłowych danych',
                  'Usunięcie danych ("prawo do bycia zapomnianym")',
                  'Ograniczenie przetwarzania',
                  'Przenoszenie danych',
                  'Sprzeciw wobec przetwarzania',
                  'Wycofanie zgody na marketing',
                ].map(right => (
                  <div key={right} className="flex items-start gap-2 text-sm text-slate-600">
                    <svg className="shrink-0 mt-0.5" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    {right}
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                Aby skorzystać z powyższych praw, napisz na <a href="mailto:kontakt@blino.pl" className="text-[#0E9E7A] hover:underline">kontakt@blino.pl</a>.
                Masz również prawo złożenia skargi do Prezesa Urzędu Ochrony Danych Osobowych (UODO).
              </p>
            </section>

            <section id="p7" className="bg-[#EDF6FF] rounded-2xl p-6 border border-[#0E9E7A]/20 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-[#0E9E7A]/20 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#0E9E7A] text-white text-xs font-black flex items-center justify-center">🍪</span>
                Pliki cookies
              </h2>
              <div className="flex gap-3 text-sm text-slate-600 mb-3">
                <svg className="shrink-0 mt-0.5" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span><strong className="text-slate-700">Niezbędne</strong> — utrzymanie sesji, bezpieczeństwo. Nie wymagają zgody (art. 173 ust. 3 Prawa telekomunikacyjnego).</span>
              </div>
              <p className="text-xs text-slate-500 bg-white/60 rounded-xl px-4 py-2">
                Blino nie używa cookies analitycznych ani marketingowych. Możesz zarządzać cookies w ustawieniach przeglądarki.
              </p>
            </section>

            <section id="p8" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">8</span>
                Bezpieczeństwo
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Stosujemy techniczne i organizacyjne środki bezpieczeństwa, w tym szyfrowanie SSL/TLS, kontrolę dostępu oraz regularne audyty bezpieczeństwa.
              </p>
            </section>

            <section id="p9" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">9</span>
                Zmiany polityki
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                O istotnych zmianach poinformujemy e-mailem lub przez komunikat na stronie z wyprzedzeniem <strong className="text-slate-700">14 dni</strong>.
              </p>
            </section>

            <div className="text-xs text-slate-400 text-center pt-2">
              Wersja: 1.0 · Ostatnia aktualizacja: styczeń 2025 ·{' '}
              <Link href="/regulamin" className="text-[#0E9E7A] hover:underline">Regulamin</Link>
            </div>

          </article>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-200 mt-6 py-6">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Blino</span>
          <div className="flex gap-4">
            <Link href="/regulamin" className="hover:text-slate-600">Regulamin</Link>
            <Link href="/" className="hover:text-slate-600">Strona główna</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
