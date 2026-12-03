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

## 3. Wdróż Edge Functions

```bash
# Zainstaluj Supabase CLI jeśli nie masz
npm install -g supabase

# Zaloguj się
supabase login

# Wdróż funkcje (w katalogu /blino)
supabase functions deploy send-sms --project-ref TWOJ_PROJECT_REF
supabase functions deploy booking-status-webhook --project-ref TWOJ_PROJECT_REF
supabase functions deploy assign-cleaner --project-ref TWOJ_PROJECT_REF
```

`TWOJ_PROJECT_REF` znajdziesz w Supabase Dashboard → Settings → General → Reference ID

## 4. Skonfiguruj Database Webhook

Supabase Dashboard → **Database → Webhooks → + Create a new hook**

| Pole | Wartość |
|---|---|
| Name | `booking-status-sms` |
| Table | `public.bookings` |
| Events | ✅ UPDATE |
| Type | HTTP Request |
| URL | `https://TWOJ_PROJECT_REF.supabase.co/functions/v1/booking-status-webhook` |
| Method | POST |
| Header: Authorization | `Bearer <SUPABASE_SERVICE_ROLE_KEY>` |

Service Role Key: Dashboard → Settings → API → `service_role` (secret)

## 5. Sprawdź czy działa

Tryb testowy (bez tokena SMSAPI): funkcja tylko loguje do konsoli.
Logi: Dashboard → Edge Functions → `send-sms` → Logs

Żeby wysłać testowego SMS:
```bash
curl -X POST https://TWOJ_PROJECT_REF.supabase.co/functions/v1/send-sms \
  -H "Authorization: Bearer <SERVICE_ROLE_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"to": "48500000000", "message": "Test Blino SMS"}'
```

## Kiedy wysyłane są SMS-y

| Zdarzenie | Do klienta | Do sprzątaczki |
|---|---|---|
| Sprzątaczka przypisana (`assigned`) | ✅ Potwierdzenie wizyty | ✅ Nowe zlecenie |
| Sprzątaczka potwierdziła (`confirmed`) | ✅ Będzie punktualnie | ❌ |
| Sprzątanie się zaczęło (`in_progress`) | ✅ Trwa sprzątanie | ❌ |
| Sprzątanie zakończone (`completed`) | ✅ + prośba o opinię | ❌ |
| Anulowane (`cancelled`) | ✅ Informacja | ✅ Informacja |

## Numery telefonów

Upewnij się że pole `phone` w tabeli `profiles` jest uzupełnione dla klientów i sprzątaczek.
Format: `+48XXXXXXXXX` lub `48XXXXXXXXX` lub `XXXXXXXXX` — wszystkie obsługiwane automatycznie.
