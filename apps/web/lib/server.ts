/** Pomocnicze funkcje tras API (tylko serwer). */
import { createClient } from '@supabase/supabase-js';

/** Klient z kluczem serwisowym: omija RLS, więc każda trasa musi sama sprawdzić, kto pyta. */
export function adminDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

/** Uruchamia szukanie sprzątaczki dla opłaconego zlecenia. Gdy się nie uda, cron ponowi próbę w ciągu 5 minut. */
export async function triggerAssign(bookingId: string, token = process.env.SUPABASE_SERVICE_ROLE_KEY!) {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assign-cleaner`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ bookingId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) console.error('[assign-cleaner]', res.status, data);
    return { ok: res.ok, data };
  } catch (e: any) {
    console.error('[assign-cleaner]', e);
    return { ok: false, data: { error: e?.message ?? 'Brak połączenia' } };
  }
}

/** Czy włączony jest tryb testowy płatności (Ustawienia w panelu admina). */
export async function testPaymentsOn(db: ReturnType<typeof adminDb>): Promise<boolean> {
  const { data } = await db.from('app_settings').select('value').eq('key', 'test_payments').maybeSingle();
  return Number(data?.value) === 1;
}
