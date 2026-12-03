# 🚀 Blino — Kompletny Przewodnik Wdrożenia
### Krok po kroku, od zera do działającej strony

---

> **Co to jest i po co?**
> Ten dokument tłumaczy jak uruchomić Blino w internecie, żeby klienci mogli zamawiać sprzątanie. Piszę tak, jakbyś nigdy wcześniej nie wdrażał aplikacji. Idź wolno, krok po kroku. Nie pomijaj żadnego punktu.

---

## 🗺️ Mapa drogi

Będziesz potrzebował 4 kont:
1. **GitHub** — tu leży kod (masz już konto)
2. **Supabase** — baza danych i logika backendowa (bezpłatny plan starczy na start)
3. **Vercel** — hosting strony (bezpłatny plan starczy na start)
4. **SMSAPI.pl** — wysyłanie SMSów (płatne, ale tanie)

---

## 📋 CZĘŚĆ 1: Supabase — Baza danych

### 1.1 Utwórz projekt w Supabase

1. Wejdź na **https://supabase.com** i zaloguj się
2. Kliknij **"New project"** (zielony przycisk)
3. Wypełnij:
   - **Name:** `blino`
   - **Database Password:** wymyśl mocne hasło (zapisz je gdzieś bezpiecznie!)
   - **Region:** `Central EU (Frankfurt)` — najbliżej Polski
4. Kliknij **"Create new project"** i poczekaj ~2 minuty aż się uruchomi

### 1.2 Znajdź swoje klucze API

Po uruchomieniu projektu:
1. W lewym menu kliknij **Settings** (ikona ⚙️)
2. Kliknij **API**
3. Zapisz gdzieś (np. w notatniku):
   - **Project URL** — wygląda tak: `https://abcdefghijklm.supabase.co`
   - **anon public** — długi ciąg znaków zaczynający się od `eyJ...`
   - **service_role secret** — drugi długi ciąg znaków (⚠️ TAJNY — nikomu nie pokazuj!)

> **Co to jest?** URL to adres twojej bazy danych. Klucze to hasła — jeden dla użytkowników (anon), jeden dla serwera (service_role).

---

## 📋 CZĘŚĆ 2: Migracje SQL — Tworzenie tabel w bazie

Teraz stworzysz wszystkie tabele w bazie danych. Musisz to zrobić **w kolejności** — każdy plik zależy od poprzedniego.

### 2.1 Otwórz edytor SQL

1. W Supabase w lewym menu kliknij **SQL Editor** (ikona 🗄️)
2. Kliknij **"New query"**

### 2.2 Uruchom pliki SQL — PO KOLEI

Dla każdego pliku poniżej:
1. Otwórz plik z folderu `/blino/` na swoim komputerze w notatniku (np. Notepad++ lub VS Code)
2. Zaznacz cały tekst (Ctrl+A) i skopiuj (Ctrl+C)
3. Wróć do Supabase SQL Editor, wklej (Ctrl+V)
4. Kliknij **"Run"** (zielony przycisk lub Ctrl+Enter)
5. Upewnij się, że nie ma czerwonych błędów
6. Przejdź do następnego pliku

**Kolejność plików:**

| Nr | Plik | Co robi |
|----|------|---------|
| 1 | `blino_schema.sql` | Główne tabele: profiles, bookings, cleaners |
| 2 | `blino_schema_additions.sql` | Dodatkowe pola do tabel |
| 3 | `blino_schema_reviews.sql` | Tabela ocen i recenzji |
| 4 | `blino_schema_additions2.sql` | Kolejne poprawki |
| 5 | `blino_schema_payments.sql` | Tabela płatności |
| 6 | `blino_schema_payment_tokens.sql` | Tokeny płatnicze (linki do płatności) |
| 7 | `blino_schema_availability.sql` | Dostępność sprzątaczek |
| 8 | `blino_schema_additions3.sql` | Ostatnie poprawki |
| 9 | `blino_schema_sms_webhook.sql` | Logi SMS |
| 10 | `blino_schema_packages.sql` | Pakiety sprzątań (5/10/20) |

> **Co jeśli pojawi się błąd?** Najczęstszy błąd to "already exists" — możesz go zignorować, oznacza że coś już było. Błędy z czerwonym "ERROR" zatrzymaj i napisz do mnie co dokładnie pisze.

### 2.3 Włącz rozszerzenia (pg_cron i pg_net)

1. W Supabase kliknij w lewym menu **Database**
2. Kliknij **Extensions**
3. Znajdź **pg_cron** — kliknij żeby włączyć (toggle na zielono)
4. Znajdź **pg_net** — kliknij żeby włączyć

> **Co to jest?** pg_cron pozwala uruchamiać zadania automatycznie co jakiś czas (np. wysyłać SMSy o 18:00). pg_net pozwala bazie danych wysyłać żądania HTTP.

### 2.4 Skonfiguruj cron job (automatyczne SMS przypomnienia)

1. W SQL Editor wklej i uruchom to (zamień `TWOJ_PROJECT_REF` i `TWOJ_SERVICE_ROLE_KEY`):

```sql
-- Ustaw adres projektu (ten sam co Project URL z kroku 1.2, bez https://)
ALTER DATABASE postgres SET app.supabase_url = 'https://TWOJ_PROJECT_REF.supabase.co';
ALTER DATABASE postgres SET app.service_role_key = 'TWOJ_SERVICE_ROLE_KEY';
```

2. Następnie uruchom plik `blino_schema_cron.sql`

> **Co to robi?** Ustawia automatyczne wysyłanie SMS przypomnień do klientów i sprzątaczek o 18:00 każdego dnia.

---

## 📋 CZĘŚĆ 3: Edge Functions — Logika serwera

Edge Functions to małe programy działające na serwerach Supabase. Blino ma 5 takich funkcji.

### 3.1 Zainstaluj Supabase CLI (narzędzie wiersza poleceń)

1. Otwórz **Terminal** na swoim komputerze:
   - Windows: wciśnij `Win+R`, wpisz `cmd`, Enter
   - Mac: wyszukaj "Terminal" w Spotlight (Cmd+Space)

2. Wpisz to polecenie i wciśnij Enter:
   ```
   npm install -g supabase
   ```
   Poczekaj aż się zainstaluje (1-2 minuty).

3. Sprawdź czy działa:
   ```
   supabase --version
   ```
   Powinno wypisać numer wersji, np. `1.x.x`

> **Co to jest npm?** To menedżer pakietów dla JavaScript — pozwala instalować programy. Powinno być już zainstalowane z Node.js.
>
> **Nie masz Node.js?** Wejdź na https://nodejs.org, pobierz wersję LTS i zainstaluj.

### 3.2 Zaloguj się do Supabase przez terminal

```
supabase login
```

Otworzy się przeglądarka — zaloguj się i kliknij "Allow". Wróć do terminala.

### 3.3 Przejdź do folderu z projektem

```
cd /ścieżka/do/blino
```

Przykład Windows: `cd C:\Users\Konrad\blino`
Przykład Mac: `cd ~/blino`

### 3.4 Połącz CLI z projektem Supabase

```
supabase link --project-ref TWOJ_PROJECT_REF
```

`TWOJ_PROJECT_REF` to część Twojego Project URL — np. jeśli URL to `https://abcdefghijk.supabase.co`, to ref to `abcdefghijk`.

Zapyta o hasło do bazy — wpisz to co ustawiłeś w kroku 1.1.

### 3.5 Ustaw sekrety (hasła dla Edge Functions)

Edge Functions potrzebują dostępu do SMSAPI. Uruchom każde polecenie osobno:

```
supabase secrets set SMSAPI_TOKEN=TWOJ_TOKEN_Z_SMSAPI
supabase secrets set SMSAPI_SENDER=Blino
```

> **Skąd wziąć token SMSAPI?**
> 1. Zarejestruj się na https://www.smsapi.pl
> 2. Załaduj konto (choćby 20 zł na testy)
> 3. W panelu SMSAPI wejdź w API → Tokeny → "Dodaj token"
> 4. Skopiuj wygenerowany token

### 3.6 Wdróż Edge Functions

Uruchom każde polecenie:

```
supabase functions deploy send-sms
supabase functions deploy send-push
supabase functions deploy assign-cleaner
supabase functions deploy booking-status-webhook
supabase functions deploy send-reminders
```

Każde wdrożenie trwa kilka sekund. Powinieneś zobaczyć `Deployed`.

> **Co to są Edge Functions?** To programy działające na serwerach Supabase — obsługują wysyłanie SMS, przypisywanie sprzątaczek do zleceń, itp.

---

## 📋 CZĘŚĆ 4: GitHub — Wgraj kod

### 4.1 Utwórz repozytorium na GitHub

1. Wejdź na https://github.com i zaloguj się
2. Kliknij **"+"** w prawym górnym rogu → **"New repository"**
3. Wypełnij:
   - **Repository name:** `blino`
   - **Private** (ważne! nie chcesz żeby kod był publiczny)
4. Kliknij **"Create repository"**

### 4.2 Wgraj kod

W terminalu, w folderze blino:

```
git init
git add .
git commit -m "Inicjalny commit — Blino v1"
git branch -M main
git remote add origin https://github.com/TWOJA_NAZWA/blino.git
git push -u origin main
```

Zamień `TWOJA_NAZWA` na swój login GitHub.

---

## 📋 CZĘŚĆ 5: Vercel — Hosting strony

### 5.1 Utwórz konto na Vercel

1. Wejdź na https://vercel.com
2. Kliknij **"Start Deploying"**
3. Zaloguj się przez GitHub (tak będzie najłatwiej)

### 5.2 Importuj projekt

1. Kliknij **"Add New..."** → **"Project"**
2. Znajdź repozytorium `blino` i kliknij **"Import"**
3. Vercel wykryje automatycznie że to Next.js

### 5.3 Ustaw zmienne środowiskowe ⚠️ WAŻNE

Przed kliknięciem Deploy musisz dodać zmienne środowiskowe. To hasła i adresy, których aplikacja potrzebuje.

Kliknij **"Environment Variables"** i dodaj każdą z poniższych:

| Nazwa zmiennej | Wartość |
|---------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Twój Project URL z kroku 1.2 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Klucz "anon public" z kroku 1.2 |
| `SUPABASE_SERVICE_ROLE_KEY` | Klucz "service_role" z kroku 1.2 |
| `NEXT_PUBLIC_SITE_URL` | Na razie wpisz `https://blino.pl` (zmienimy potem) |

> **Jak dodać?** Wpisz nazwę w pole "Key", wartość w pole "Value", kliknij "Add".

### 5.4 Ustaw katalog roboczy

W sekcji **"Root Directory"** wpisz: `apps/web`

> **Dlaczego?** Kod strony jest w podfolderze `apps/web`, nie w głównym folderze projektu.

### 5.5 Wdróż!

Kliknij **"Deploy"** i poczekaj ~3 minuty. Zobaczyć powinnaś animację i na końcu zielony ekran z konfetti 🎉

Vercel wyświetli adres Twojej strony, np. `blino.vercel.app`.

---

## 📋 CZĘŚĆ 6: Domena — Podłącz blino.pl

> Zakładam że masz już wykupioną domenę blino.pl. Jeśli nie — kup ją np. na domeny.pl lub OVH.

### 6.1 Dodaj domenę w Vercel

1. W projekcie Vercel kliknij **Settings** → **Domains**
2. Wpisz `blino.pl` i kliknij **Add**
3. Vercel pokaże Ci rekordy DNS do ustawienia

### 6.2 Ustaw DNS u rejestratora domeny

W panelu gdzie masz domenę (np. domeny.pl):
1. Wejdź w ustawienia DNS
2. Dodaj rekord **A** lub **CNAME** zgodnie z instrukcją Vercel
3. Poczekaj do 24 godzin (zwykle 15-30 minut)

### 6.3 Zaktualizuj zmienną środowiskową

W Vercel → Settings → Environment Variables:
Zmień `NEXT_PUBLIC_SITE_URL` z `https://blino.vercel.app` na `https://blino.pl`

Potem w projekcie Vercel kliknij **Deployments** → **Redeploy** (trzy kropki przy ostatnim deploymencie).

---

## 📋 CZĘŚĆ 7: Supabase Auth — Skonfiguruj logowanie

### 7.1 Ustaw adres strony w Supabase

1. W Supabase kliknij **Authentication** → **URL Configuration**
2. W polu **Site URL** wpisz: `https://blino.pl`
3. W **Redirect URLs** dodaj:
   - `https://blino.pl/**`
   - `https://blino.vercel.app/**` (jako zapasowy)
4. Kliknij **Save**

### 7.2 Skonfiguruj email

1. W Supabase kliknij **Authentication** → **Email Templates**
2. Możesz dostosować wygląd emaili potwierdzających rejestrację

---

## 📋 CZĘŚĆ 8: Utwórz pierwsze konto managera

### 8.1 Zarejestruj się przez stronę

1. Wejdź na swoją stronę (np. `https://blino.vercel.app`)
2. Kliknij "Rejestracja" i zarejestruj się używając adresu blinostart@gmail.com

### 8.2 Nadaj uprawnienia managera

1. W Supabase kliknij **SQL Editor**
2. Uruchom to zapytanie (zamień email na swój):

```sql
UPDATE profiles
SET role = 'manager'
WHERE email = 'blinostart@gmail.com';
```

3. Zaloguj się ponownie na stronie — powinieneś zobaczyć panel admina

---

## 📋 CZĘŚĆ 9: Testowanie — Sprawdź czy wszystko działa

Idź po kolei przez tę listę i oznaczaj co działa:

### ✅ Lista kontrolna

**Rejestracja i logowanie:**
- [ ] Rejestracja nowego klienta działa
- [ ] Email potwierdzający przychodzi
- [ ] Logowanie działa
- [ ] Po zalogowaniu widać dashboard

**Panel klienta:**
- [ ] Formularz nowego zamówienia działa (wybór usługi, daty, godziny, adresu)
- [ ] Po złożeniu zamówienia pojawia się na liście ze statusem "Oczekuje na płatność"
- [ ] Link płatniczy się generuje
- [ ] Panel pakietów wyświetla się poprawnie

**Panel managera (zaloguj się jako manager):**
- [ ] Widać listę wszystkich zleceń
- [ ] Możesz przypisać sprzątaczkę do zlecenia
- [ ] Możesz zmienić status zlecenia
- [ ] Panel sprzątaczek wyświetla się

**Panel sprzątaczki:**
- [ ] Zarejestruj konto sprzątaczki
- [ ] W Supabase SQL ustaw jej rolę: `UPDATE profiles SET role = 'cleaner' WHERE email = '...'`
- [ ] Sprzątaczka widzi swoje zlecenia
- [ ] Może zaakceptować / zacząć / zakończyć zlecenie

**SMS:**
- [ ] Wejdź w Supabase → Functions → send-sms
- [ ] Kliknij "Test function" i wyślij testowy SMS na swój numer

---

## 📋 CZĘŚĆ 10: Co zostawić na później

Te rzeczy są już przygotowane w kodzie, ale wymagają dodatkowych kroków biznesowych:

### 🔴 Przelewy24 (płatności kartą/BLIK)
- Wymaga rejestracji spółki w Polsce
- Plik `lib/przelewy24.ts` jest już gotowy — wystarczy dodać klucze API
- Na razie klienci płacą przez link (manualnie przelewem)

### 🟡 Powiadomienia push (aplikacja mobilna)
- Edge Function `send-push` jest gotowa
- Wymaga konfiguracji Firebase Cloud Messaging (FCM)
- Na razie SMS wystarczą

---

## 🆘 Najczęstsze problemy

### "Strona nie ładuje się"
- Sprawdź Vercel → Deployments czy build przeszedł bez błędów
- Sprawdź czy zmienne środowiskowe są poprawnie ustawione

### "Nie mogę się zalogować"
- Sprawdź Supabase → Authentication → URL Configuration (Site URL musi się zgadzać)
- Sprawdź czy email potwierdzający nie trafił do spamu

### "SMSy nie są wysyłane"
- Sprawdź czy masz środki na koncie SMSAPI
- Sprawdź czy `SMSAPI_TOKEN` jest poprawnie ustawiony w sekretach Supabase

### "Sprzątaczka nie jest przypisywana automatycznie"
- Sprawdź Supabase → Functions → assign-cleaner → Logs
- Sprzątaczka musi mieć wypełniony profil i dostępność

---

## 📞 Gdy coś nie działa — czego szukać

1. **Vercel logs:** Vercel → Projekt → Deployments → kliknij na deployment → "Build Logs"
2. **Supabase logs:** Supabase → Edge Functions → kliknij funkcję → "Logs"
3. **Supabase auth logs:** Supabase → Authentication → "Logs"
4. **SQL błędy:** Supabase → Database → "Logs"

---

*Przewodnik stworzony dla Blino · Grudzień 2026*
