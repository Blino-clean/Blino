/**
 * expire-offers — cron co 5 minut (nagłówek x-cron-secret).
 * 1. Zamyka oferty bez odpowiedzi.
 * 2. Każde opłacone zlecenie bez sprzątaczki i bez czekającej oferty przekazuje do assign-cleaner
 *    (także takie, przy którym pierwsze wywołanie się nie powiodło albo ktoś zwolnił termin).
 * Alert e-mail o braku kandydatek wysyła assign-cleaner, i to tylko raz: gdy właśnie wygasła oferta.
 */
import { adminDb, callFunction, corsHeaders, getCaller, json, warsawMs } from '../_shared/common.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller?.server) return json({ error: 'Unauthorized' }, 401);
  try {
    const db = adminDb();
    const { data: stale, error } = await db.from('booking_offers').update({ status: 'expired' })
      .eq('status', 'pending').lt('expires_at', new Date().toISOString()).select('booking_id');
    if (error) throw error;
    const justExpired = new Set((stale ?? []).map((o: any) => o.booking_id));

    const { data: waiting, error: wErr } = await db.from('bookings')
      .select('id, scheduled_date, scheduled_time').eq('status', 'paid').is('cleaner_id', null)
      .order('scheduled_date').limit(50);
    if (wErr) throw wErr;

    let offered = 0;
    for (const b of waiting ?? []) {
      if (warsawMs(b.scheduled_date, b.scheduled_time) < Date.now()) continue;
      const r = await callFunction('assign-cleaner', { bookingId: b.id, silent: !justExpired.has(b.id) });
      if (r.ok && r.data?.expiresAt) offered++;
    }
    return json({ ok: true, expired: justExpired.size, waiting: waiting?.length ?? 0, offered });
  } catch (err) {
    console.error('[expire-offers]', err);
    return json({ ok: false, error: String(err) }, 500);
  }
});
