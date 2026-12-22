/**
 * booking-status-webhook — woła go wyzwalacz w bazie po zmianie statusu zlecenia (nagłówek x-cron-secret).
 * Wysyła SMS (send-sms) oraz e-maile, których nie wysyła nikt inny:
 *  - odwołane zlecenie  → sprzątaczka,
 *  - ręczny przydział przez admina → sprzątaczka i klient (przy przyjęciu oferty maila wysyła accept-offer).
 */
import { adminDb, APP_URL, button, callFunction, corsHeaders, dayLabel, details, emailOf, esc, getCaller, json, sendEmail } from '../_shared/common.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller?.server) return json({ error: 'Unauthorized' }, 401);
  try {
    const { record, old_record } = await req.json();
    const status = record?.status;
    if (!record?.id || status === old_record?.status || !['assigned', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      return json({ ok: true, skipped: true });
    }

    const db = adminDb();
    const { data: b } = await db.from('bookings')
      .select('id, client_id, cleaner_id, scheduled_date, scheduled_time, duration_hours, address_snapshot, cleaner_price').eq('id', record.id).maybeSingle();
    if (!b) return json({ ok: true, skipped: true });

    const a = b.address_snapshot ?? {};
    const info: [string, unknown][] = [
      ['Data', dayLabel(b.scheduled_date)], ['Godzina', String(b.scheduled_time).slice(0, 5)], ['Czas trwania', `${b.duration_hours} h`],
      ['Adres', [a.street, a.district, a.city].filter(Boolean).join(', ')],
    ];

    if (status === 'cancelled' && b.cleaner_id) {
      const pay = Number(b.cleaner_price ?? 0);
      await sendEmail(await emailOf(db, b.cleaner_id), `Zlecenie odwołane: ${dayLabel(b.scheduled_date)}, ${String(b.scheduled_time).slice(0, 5)}`, '❌ Zlecenie odwołane',
        `<p>To zlecenie zostało odwołane. Nie musisz przyjeżdżać.</p>${details(info)}
         ${pay > 0 ? `<p>Za późne odwołanie należy Ci się <strong>${pay.toFixed(2)} zł</strong>. Kwota jest w zakładce Zarobki.</p>` : ''}`);
    }

    if (status === 'assigned' && b.cleaner_id) {
      const { data: accepted } = await db.from('booking_offers').select('id')
        .eq('booking_id', b.id).eq('cleaner_id', b.cleaner_id).eq('status', 'accepted').limit(1);
      if (!accepted?.length) {
        const { data: cleaner } = await db.from('profiles').select('full_name').eq('id', b.cleaner_id).maybeSingle();
        await sendEmail(await emailOf(db, b.cleaner_id), `Przydzielono Ci zlecenie: ${dayLabel(b.scheduled_date)}`, '🧹 Masz nowe zlecenie',
          `<p>Administrator przydzielił Ci to zlecenie.</p>${details(info)}${button(`${APP_URL}/cleaner`, 'Otwórz panel')}`);
        await sendEmail(await emailOf(db, b.client_id), `Sprzątanie potwierdzone: ${dayLabel(b.scheduled_date)}`, '✅ Sprzątanie potwierdzone',
          `${details(info)}<p>Przyjedzie: <strong>${esc(cleaner?.full_name ?? 'nasza sprzątaczka')}</strong></p>${button(`${APP_URL}/dashboard`, 'Zobacz zlecenie')}`);
      }
    }

    const sms = await callFunction('send-sms', { bookingId: b.id, event: status });
    return json({ ok: true, event: status, sms: sms.data });
  } catch (err) {
    console.error('[booking-status-webhook]', err);
    return json({ ok: false, error: String(err) });
  }
});
