import Link from 'next/link';

export const metadata = {
  title: 'Blino — Regulamin',
  description: 'Regulamin świadczenia usług sprzątania przez blino.',
};

const sections = [
  { id: 's1', title: '§1. Postanowienia ogólne' },
  { id: 's2', title: '§2. Definicje' },
  { id: 's3', title: '§3. Rejestracja i konto' },
  { id: 's4', title: '§4. Rezerwacja usługi' },
  { id: 's5', title: '§5. Płatności' },
  { id: 's6', title: '§6. Anulowanie i zmiany' },
  { id: 's6a', title: '§6a. Prawo odstąpienia' },
  { id: 's7', title: '§7. Realizacja usługi' },
  { id: 's8', title: '§8. Reklamacje' },
  { id: 's9', title: '§9. Dane osobowe' },
  { id: 's10', title: '§10. Postanowienia końcowe' },
];

export default function ReguaminPage() {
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
          <span className="font-bold text-white">Regulamin</span>
        </div>
      </header>

      {/* Hero band */}
      <div className="bg-[#13274F] pb-8 pt-2">
        <div className="max-w-5xl mx-auto px-6">
          <h1 className="text-2xl font-black text-white mb-1">Regulamin blino</h1>
          <p className="text-white/50 text-sm">Obowiązuje od: 1 stycznia 2025 r.</p>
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
            </div>
          </aside>

          {/* Content */}
          <article className="space-y-8">

            <section id="s1" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">1</span>
                Postanowienia ogólne
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Niniejszy Regulamin określa zasady korzystania z platformy blino dostępnej pod adresem <strong>blino.pl</strong>, za pośrednictwem której Użytkownicy mogą zamawiać usługi sprzątania.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Usługodawcą jest firma blino z siedzibą w Polsce.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Korzystanie z platformy oznacza akceptację niniejszego Regulaminu.</li>
              </ol>
            </section>

            <section id="s2" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">2</span>
                Definicje
              </h2>
              <dl className="space-y-3 text-sm text-slate-600">
                {[
                  ['Platforma', 'Serwis internetowy dostępny pod adresem blino.pl.'],
                  ['Użytkownik', 'Osoba fizyczna korzystająca z Platformy w celu zamówienia usługi sprzątania.'],
                  ['Zespół sprzątający', 'Osoba lub osoby fizyczne świadczące usługi sprzątania za pośrednictwem Platformy.'],
                  ['Rezerwacja', 'Zamówienie usługi sprzątania złożone przez Użytkownika.'],
                ].map(([term, def]) => (
                  <div key={term} className="flex gap-3">
                    <dt className="font-semibold text-[#13274F] shrink-0 w-40">{term}</dt>
                    <dd className="text-slate-500 leading-relaxed">{def}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section id="s3" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">3</span>
                Rejestracja i konto
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Korzystanie z pełnej funkcjonalności Platformy wymaga założenia konta.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Użytkownik zobowiązany jest do podania prawdziwych danych podczas rejestracji.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Użytkownik odpowiada za bezpieczeństwo swojego hasła i poufność danych logowania.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>Jedno konto może być przypisane wyłącznie do jednej osoby fizycznej.</li>
              </ol>
            </section>

            <section id="s4" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">4</span>
                Rezerwacja usługi
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Rezerwacji można dokonać za pośrednictwem Platformy po zalogowaniu na konto.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Użytkownik wybiera: rodzaj usługi, adres, datę, godzinę oraz liczbę godzin.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Potwierdzenie rezerwacji następuje po dokonaniu płatności.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>blino zastrzega sobie prawo do anulowania rezerwacji w przypadku braku dostępności Zespołu sprzątającego, informując Użytkownika niezwłocznie.</li>
              </ol>
            </section>

            <section id="s5" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">5</span>
                Płatności
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Ceny usług podane są w złotych polskich (PLN) i są cenami brutto.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Płatność realizowana jest z góry, przed wykonaniem usługi.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Obsługę płatności zapewnia zewnętrzny operator płatności (Przelewy24).</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>blino nie przechowuje danych kart płatniczych Użytkowników.</li>
              </ol>
            </section>

            <section id="s6" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">6</span>
                Anulowanie i zmiana rezerwacji
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Użytkownik może anulować rezerwację bez kosztów najpóźniej <strong className="text-slate-700">12 godzin</strong> przed planowaną usługą.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Anulowanie na mniej niż 12 godzin przed planowaną usługą skutkuje opłatą w wysokości <strong className="text-slate-700">50% ceny usługi</strong>, a na mniej niż 3 godziny przed usługą lub w razie nieobecności Użytkownika w umówionym terminie – opłatą w wysokości <strong className="text-slate-700">100% ceny usługi</strong>. Sprzątanie opłacone z pakietu, anulowane na mniej niż 12 godzin przed usługą, jest zużywane z pakietu.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Zmiany rezerwacji można dokonać w panelu klienta lub kontaktując się z blino.</li>
              </ol>
            </section>

            <section id="s6a" className="bg-[#EDF6FF] rounded-2xl p-6 border border-[#0E9E7A]/20 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-[#0E9E7A]/20 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#0E9E7A] text-white text-xs font-black flex items-center justify-center">!</span>
                §6a. Prawo odstąpienia od umowy
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Użytkownik będący konsumentem ma prawo odstąpić od umowy zawartej na odległość w terminie 14 dni bez podania przyczyny.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Prawo odstąpienia wygasa, jeżeli blino wykonało usługę w pełni za wyraźną, uprzednią zgodą Użytkownika, który przed rozpoczęciem świadczenia przyjął do wiadomości, że po wykonaniu usługi utraci prawo do odstąpienia (art. 38 ust. 1 pkt 1 ustawy o prawach konsumenta z dnia 30 maja 2014 r.).</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Potwierdzenie zgody następuje poprzez zaznaczenie stosownego pola wyboru podczas składania zamówienia.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>W przypadku braku zgody, termin na odstąpienie liczy się od dnia zawarcia umowy. Oświadczenie należy przesłać na adres: <strong className="text-[#13274F]">kontakt@blino.pl</strong></li>
              </ol>
            </section>

            <section id="s7" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">7</span>
                Realizacja usługi
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Zespół sprzątający ma obowiązek stawić się punktualnie pod wskazanym adresem.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Użytkownik zobowiązany jest do zapewnienia dostępu do lokalu w umówionym czasie.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>W przypadku braku dostępu do lokalu z winy Użytkownika, opłata za usługę nie jest zwracana.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>blino nie ponosi odpowiedzialności za rzeczy osobiste pozostawione bez należytego zabezpieczenia.</li>
              </ol>
            </section>

            <section id="s8" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">8</span>
                Reklamacje
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>Reklamacje dotyczące jakości usługi należy zgłaszać w ciągu <strong className="text-slate-700">24 godzin</strong> od jej wykonania.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>Reklamacje można składać drogą elektroniczną na adres: <strong className="text-slate-700">kontakt@blino.pl</strong></li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>blino rozpatruje reklamacje w ciągu 14 dni roboczych.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">4.</span>W uzasadnionych przypadkach blino może zaproponować ponowne wykonanie usługi lub częściowy zwrot kosztów.</li>
              </ol>
            </section>

            <section id="s9" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">9</span>
                Ochrona danych osobowych
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">Zasady przetwarzania danych osobowych opisane są w{' '}
                <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] font-medium hover:underline">Polityce Prywatności</Link>.
              </p>
            </section>

            <section id="s10" className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
              <h2 className="text-base font-bold text-[#13274F] mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#EDF6FF] text-[#0E9E7A] text-xs font-black flex items-center justify-center">10</span>
                Postanowienia końcowe
              </h2>
              <ol className="space-y-2 text-sm text-slate-600 leading-relaxed list-none">
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">1.</span>blino zastrzega sobie prawo do zmiany Regulaminu. O zmianach Użytkownicy będą informowani z 14-dniowym wyprzedzeniem.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">2.</span>W sprawach nieuregulowanych niniejszym Regulaminem zastosowanie mają przepisy prawa polskiego.</li>
                <li className="flex gap-3"><span className="text-[#0E9E7A] font-semibold shrink-0">3.</span>Wszelkie spory rozstrzygane będą przez sąd właściwy dla siedziby blino.</li>
              </ol>
            </section>

          </article>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-200 mt-10 py-6">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Blino</span>
          <div className="flex gap-4">
            <Link href="/polityka-prywatnosci" className="hover:text-slate-600">Polityka prywatności</Link>
            <Link href="/" className="hover:text-slate-600">Strona główna</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
