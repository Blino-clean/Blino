# Blino — Setup Guide

## 1. Supabase
1. Create project at supabase.com
2. Go to **Database → SQL Editor → New query**
3. Paste contents of `blino_schema.sql` and run
4. Copy your project URL and anon key from **Settings → API**

## 2. Environment variables
```bash
cp .env.example apps/client/.env
cp .env.example apps/cleaner/.env
cp .env.example apps/admin/.env.local
```
Fill in your Supabase credentials in each file.

## 3. Install dependencies
```bash
npm install
```

## 4. Run apps

**Client app (iOS/Android):**
```bash
cd apps/client && npx expo start
```

**Cleaner app (iOS/Android):**
```bash
cd apps/cleaner && npx expo start
```

**Admin panel (web):**
```bash
cd apps/admin && npm run dev
# Open http://localhost:3000
```

## 5. First user
- Register in the client app → automatically gets `role: client`
- Register in the cleaner app → automatically gets `role: cleaner` + cleaner_profile created
- To make yourself an admin: in Supabase → Table Editor → profiles → update your row's `role` to `manager` or `owner`

## 6. Przelewy24 (payments)
1. Register at przelewy24.pl
2. Get merchant ID, POS ID, CRC, secret key
3. Add to .env files
4. Payment integration files are in `apps/client/app/booking/` (to be implemented)

## 7. Deploy admin panel
```bash
# Vercel (recommended)
cd apps/admin && npx vercel
```

## 8. Build mobile apps (EAS)
```bash
npm install -g eas-cli
cd apps/client && eas build --platform all
cd apps/cleaner && eas build --platform all
```

## Architecture
```
blino/
├── apps/
│   ├── client/     — React Native / Expo (klienci)
│   ├── cleaner/    — React Native / Expo (sprzątaczki)
│   └── admin/      — Next.js 14 (panel zarządzania)
└── packages/
    ├── types/      — Wspólne typy TypeScript
    └── api/        — Supabase API functions
```
