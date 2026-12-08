// @ts-nocheck
import Link from 'next/link';

export const metadata = {
  title: 'Polityka prywatności — blino',
  description: 'Polityka prywatności i ochrony danych osobowych blino.',
};

export default function PolitykaPrywatnosci() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/" className="text-slate-400 hover:text-slate-600">←</Link>
          <span className="font-bold text-slate-800">Polityka prywatności</span>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-4 py-10 prose prose-slate">
        <h1>Polityka prywatności blino</h1>
        <p className="text-slate-500 text-sm">Obowiązuje od: 1 stycznia 2025 r.</p>

        <h2>§1. Administrator danych</h2>
        <p>Administratorem Twoich danych osobowych jest firma <strong>blino</strong> z siedzibą w Polsce. Kontakt w sprawach ochrony danych: <strong>kontakt@blino.pl</strong></p>

        <h2>§2. Jakie dane zbieramy</h2>
        <p>W ramach korzystania z Platformy przetwarzamy następujące dane:</p>
        <ul>
          <li><strong>Dane rejestracyjne:</strong> imię, nazwisko, adres e-mail, numer telefonu</li>
          <li><strong>Dane adresowe:</strong> adres świadczenia usługi (ulica, miasto, piętro, uwagi dostępu)</li>
          <li><strong>Dane transakcyjne:</strong> historia zamówień, płatności</li>
          <li><strong>Dane techniczne:</strong> adres IP, rodzaj przeglądarki, pliki cookies</li>
        </ul>

        <h2>§3. Cel i podstawa przetwarzania</h2>
        <p>Twoje dane przetwarzamy w następujących celach:</p>
        <ul>
          <li><strong>Realizacja umowy</strong> (art. 6 ust. 1 lit. b RODO) — obsługa rezerwacji i płatności</li>
          <li><strong>Obowiązki prawne</strong> (art. 6 ust. 1 lit. c RODO) — wystawianie faktur, przechowywanie dokumentacji</li>
          <li><strong>Uzasadniony interes</strong> (art. 6 ust. 1 lit. f RODO) — bezpieczeństwo, komunikacja z klientem, poprawa usług</li>
          <li><strong>Zgoda</strong> (art. 6 ust. 1 lit. a RODO) — marketing, newslettery (możesz ją wycofać w każdym momencie)</li>
        </ul>

        <h2>§4. Przekazywanie danych</h2>
        <p>Twoje dane możemy przekazywać:</p>
        <ul>
          <li><strong>Sprzątaczkom</strong> — tylko dane niezbędne do realizacji usługi (imię, adres, numer telefonu)</li>
          <li><strong>Operatorom płatności</strong> — Przelewy24 (Polska)</li>
          <li><strong>Dostawcom infrastruktury</strong> — Supabase, Vercel (serwery w UE lub objęte odpowiednimi zabezpieczeniami)</li>
          <li><strong>Dostawcom komunikacji</strong> — operatorzy SMS, e-mail</li>
        </ul>
        <p>Nie sprzedajemy danych osobowych podmiotom trzecim.</p>

        <h2>§5. Okres przechowywania</h2>
        <ul>
          <li>Dane konta — przez czas trwania umowy + 3 lata po jej zakończeniu</li>
          <li>Dane transakcyjne — 5 lat (wymogi podatkowe)</li>
          <li>Dane marketingowe — do wycofania zgody</li>
        </ul>

        <h2>§6. Twoje prawa</h2>
        <p>Masz prawo do:</p>
        <ul>
          <li>Dostępu do swoich danych</li>
          <li>Sprostowania nieprawidłowych danych</li>
          <li>Usunięcia danych ("prawo do bycia zapomnianym")</li>
          <li>Ograniczenia przetwarzania</li>
          <li>Przenoszenia danych</li>
          <li>Sprzeciwu wobec przetwarzania</li>
          <li>Wycofania zgody na marketing w dowolnym momencie</li>
        </ul>
        <p>Aby skorzystać z powyższych praw, skontaktuj się: <strong>kontakt@blino.pl</strong></p>
        <p>Masz również prawo złożenia skargi do Prezesa Urzędu Ochrony Danych Osobowych (UODO).</p>

        <h2>§7. Pliki cookies</h2>
        <p>Platforma wykorzystuje pliki cookies w celu:</p>
        <ul>
          <li><strong>Niezbędne:</strong> utrzymanie sesji, bezpieczeństwo (nie wymagają zgody)</li>
          <li><strong>Analityczne:</strong> analiza ruchu na stronie (wymagają zgody)</li>
          <li><strong>Marketingowe:</strong> remarketinng, spersonalizowane reklamy (wymagają zgody)</li>
        </ul>
        <p>Możesz zarządzać cookies w ustawieniach przeglądarki lub przez baner cookies na stronie.</p>

        <h2>§8. Bezpieczeństwo</h2>
        <p>Stosujemy techniczne i organizacyjne środki bezpieczeństwa, w tym szyfrowanie SSL, kontrolę dostępu i regularne audyty bezpieczeństwa.</p>

        <h2>§9. Zmiany polityki</h2>
        <p>O istotnych zmianach w Polityce Prywatności poinformujemy e-mailem lub przez komunikat na stronie z wyprzedzeniem 14 dni.</p>

        <div className="mt-10 pt-6 border-t border-slate-200 text-sm text-slate-400">
          Wersja: 1.0 · Ostatnia aktualizacja: styczeń 2025 ·{' '}
          <Link href="/regulamin" className="text-[#0E9E7A] hover:underline">Regulamin</Link>
        </div>
      </div>
    </div>
  );
}
