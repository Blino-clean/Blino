# Blino — Konfiguracja SMS (SMSAPI.pl)

## 1. Załóż konto SMSAPI

1. Wejdź na https://smsapi.pl i zarejestruj się
2. Doładuj konto (minimum 10 zł na testy)
3. W panelu SMSAPI: **Ustawienia → API → Wygeneruj token OAuth**
4. Opcjonalnie: **Nadawcy SMS → Dodaj nadawcę** → wpisz `Blino` (wymaga weryfikacji ~1-2 dni robocze)
   - Bez zatwierdzonej nazwy SMS wychodzi jako numer — działają normalnie, tylko bez brandu

## 2. Ustaw Secrets w Supabase

Dashboard → **Edge Functions → Manage secrets** → dodaj:

| Klucz | Wartość |
|---|---|
| `SMSAPI_TOKEN` | token z panelu SMSAPI |
| `SMSAPI_FROM` | `Blino` (lub pomiń jeśli nazwa nie jest jeszcze zatwierdzona) |

## 3. Wdróż funkcje

W katalogu projektu: `supabase functions deploy --no-verify-jwt` (każda funkcja sama sprawdza, kto ją woła).

## 4. Powiadomienia po zmianie statusu

Działają z bazy (wyzwalacz `trg_booking_status_sms` z pliku `blino_schema_2026_12_22_poprawki.sql`).
**Nie twórz webhooka w Dashboard → Database → Webhooks**: SMS-y wychodziłyby podwójnie.

## 5. Sprawdź, czy działa

Bez `SMSAPI_TOKEN` funkcja `send-sms` tylko zapisuje treść w logach (Dashboard → Edge Functions → send-sms → Logs).

## Kiedy wysyłane są SMS-y

| Zdarzenie | Do klienta | Do sprzątaczki |
|---|---|---|
| Przydzielona (`assigned`) | tak | tak |
| Sprzątanie się zaczęło (`in_progress`) | tak | nie |
| Zakończone (`completed`) | tak, z prośbą o ocenę | nie |
| Odwołane (`cancelled`) | tak | tak |
| Dzień przed wizytą | tak | tak |

## Numery telefonów

Upewnij się że pole `phone` w tabeli `profiles` jest uzupełnione dla klientów i sprzątaczek.
Format: `+48XXXXXXXXX` lub `48XXXXXXXXX` lub `XXXXXXXXX` — wszystkie obsługiwane automatycznie.
