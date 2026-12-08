import Link from 'next/link';

export const metadata = {
  title: 'Regulamin — blino',
  description: 'Regulamin świadczenia usług sprzątania przez blino.',
};

export default function ReguaminPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/" className="text-slate-400 hover:text-slate-600">←</Link>
          <span className="font-bold text-slate-800">Regulamin</span>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-4 py-10 prose prose-slate">
        <h1>Regulamin świadczenia usług blino</h1>
        <p className="text-slate-500 text-sm">Obowiązuje od: 1 stycznia 2025 r.</p>

        <h2>§1. Postanowienia ogólne</h2>
        <p>1. Niniejszy Regulamin określa zasady korzystania z platformy blino dostępnej pod adresem <strong>blino.pl</strong>, za pośrednictwem której Użytkownicy mogą zamawiać usługi sprzątania.</p>
        <p>2. Usługodawcą jest firma blino z siedzibą w Polsce.</p>
        <p>3. Korzystanie z platformy oznacza akceptację niniejszego Regulaminu.</p>

        <h2>§2. Definicje</h2>
        <p><strong>Platforma</strong> — serwis internetowy dostępny pod adresem blino.pl.</p>
        <p><strong>Użytkownik</strong> — osoba fizyczna korzystająca z Platformy w celu zamówienia usługi sprzątania.</p>
        <p><strong>Sprzątaczka</strong> — osoba fizyczna świadcząca usługi sprzątania za pośrednictwem Platformy.</p>
        <p><strong>Rezerwacja</strong> — zamówienie usługi sprzątania złożone przez Użytkownika.</p>

        <h2>§3. Rejestracja i konto</h2>
        <p>1. Korzystanie z pełnej funkcjonalności Platformy wymaga założenia konta.</p>
        <p>2. Użytkownik zobowiązany jest do podania prawdziwych danych podczas rejestracji.</p>
        <p>3. Użytkownik odpowiada za bezpieczeństwo swojego hasła i poufność danych logowania.</p>
        <p>4. Jedno konto może być przypisane wyłącznie do jednej osoby fizycznej.</p>

        <h2>§4. Rezerwacja usługi</h2>
        <p>1. Rezerwacji można dokonać za pośrednictwem Platformy po zalogowaniu na konto.</p>
        <p>2. Użytkownik wybiera: rodzaj usługi, adres, datę, godzinę oraz liczbę godzin.</p>
        <p>3. Potwierdzenie rezerwacji następuje po dokonaniu płatności.</p>
        <p>4. blino zastrzega sobie prawo do anulowania rezerwacji w przypadku braku dostępności Sprzątaczki, informując Użytkownika niezwłocznie.</p>

        <h2>§5. Płatności</h2>
        <p>1. Ceny usług podane są w złotych polskich (PLN) i są cenami brutto.</p>
        <p>2. Płatność realizowana jest z góry, przed wykonaniem usługi.</p>
        <p>3. Obsługę płatności zapewnia zewnętrzny operator płatności (Przelewy24).</p>
        <p>4. blino nie przechowuje danych kart płatniczych Użytkowników.</p>

        <h2>§6. Anulowanie i zmiana rezerwacji</h2>
        <p>1. Użytkownik może anulować rezerwację bez kosztów najpóźniej <strong>12 godzin</strong> przed planowaną usługą.</p>
        <p>2. Anulowanie w ciągu 12 godzin od usługi może skutkować potrąceniem opłaty manipulacyjnej w wysokości 50% ceny usługi.</p>
        <p>3. Zmiany rezerwacji można dokonać w panelu klienta lub kontaktując się z blino.</p>

        <h2>§6a. Prawo odstąpienia od umowy</h2>
        <p>1. Użytkownik będący konsumentem ma prawo odstąpić od umowy zawartej na odległość w terminie 14 dni bez podania przyczyny.</p>
        <p>2. Prawo odstąpienia wygasa, jeżeli blino wykonało usługę w pełni za wyraźną, uprzednią zgodą Użytkownika, który przed rozpoczęciem świadczenia przyjął do wiadomości, że po wykonaniu usługi utraci prawo do odstąpienia (art. 38 ust. 1 pkt 1 ustawy o prawach konsumenta z dnia 30 maja 2014 r.).</p>
        <p>3. Potwierdzenie zgody, o której mowa w ust. 2, następuje poprzez zaznaczenie stosownego pola wyboru podczas składania zamówienia.</p>
        <p>4. W przypadku braku zgody, o której mowa w ust. 2, termin na odstąpienie liczy się od dnia zawarcia umowy. Oświadczenie o odstąpieniu należy przesłać na adres: <strong>kontakt@blino.pl</strong></p>

        <h2>§7. Realizacja usługi</h2>
        <p>1. Zespół sprzątający ma obowiązek stawić się punktualnie pod wskazanym adresem.</p>
        <p>2. Użytkownik zobowiązany jest do zapewnienia dostępu do lokalu w umówionym czasie.</p>
        <p>3. W przypadku braku dostępu do lokalu z winy Użytkownika, opłata za usługę nie jest zwracana.</p>
        <p>4. blino nie ponosi odpowiedzialności za rzeczy osobiste pozostawione bez należytego zabezpieczenia.</p>

        <h2>§8. Reklamacje</h2>
        <p>1. Reklamacje dotyczące jakości usługi należy zgłaszać w ciągu <strong>24 godzin</strong> od jej wykonania.</p>
        <p>2. Reklamacje można składać drogą elektroniczną na adres: <strong>kontakt@blino.pl</strong></p>
        <p>3. blino rozpatruje reklamacje w ciągu 14 dni roboczych.</p>
        <p>4. W uzasadnionych przypadkach blino może zaproponować ponowne wykonanie usługi lub częściowy zwrot kosztów.</p>

        <h2>§9. Ochrona danych osobowych</h2>
        <p>Zasady przetwarzania danych osobowych opisane są w <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] hover:underline">Polityce Prywatności</Link>.</p>

        <h2>§10. Postanowienia końcowe</h2>
        <p>1. blino zastrzega sobie prawo do zmiany Regulaminu. O zmianach Użytkownicy będą informowani z 14-dniowym wyprzedzeniem.</p>
        <p>2. W sprawach nieuregulowanych niniejszym Regulaminem zastosowanie mają przepisy prawa polskiego.</p>
        <p>3. Wszelkie spory rozstrzygane będą przez sąd właściwy dla siedziby blino.</p>

        <div className="mt-10 pt-6 border-t border-slate-200 text-sm text-slate-400">
          Wersja: 1.0 · Ostatnia aktualizacja: styczeń 2025 ·{' '}
          <Link href="/polityka-prywatnosci" className="text-[#0E9E7A] hover:underline">Polityka prywatności</Link>
        </div>
      </div>
    </div>
  );
}
