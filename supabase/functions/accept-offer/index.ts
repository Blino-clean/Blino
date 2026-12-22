/**
 * accept-offer  { offerId, action: 'accept' | 'reject' }
 * Woła sprzątaczka, do której należy oferta (jej token logowania), albo administrator.
 * Przyjęcie działa tylko, gdy zlecenie nadal jest opłacone i wolne (np. klient go w tym czasie nie odwołał).
 */
import { adminDb, APP_URL, button, callFunction, corsHeaders, dayLabel, details, emailOf, esc, getCaller, json, sendEmail } from '../_shared/common.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { offerId, action } = await req.json();
    if (!offerId || !['accept', 'reject'].includes(action)) return json({ error: 'Nieprawidłowe zapytanie' }, 400);

    const caller = await getCaller(req);
    if (!caller) return json({ error: 'Zaloguj się ponownie.' }, 401);

    const db = adminDb();
    const { data: offer } = await db.from('booking_offers')
      .select('id, booking_id, cleaner_id, status, expires_at').eq('id', offerId).maybeSingle();
    if (!offer) return json({ error: 'Nie znaleziono oferty.' }, 404);
    if (!caller.server && !caller.isAdmin && caller.id !== offer.cleaner_id) return json({ error: 'To nie jest Twoja oferta.' }, 403);
    if (offer.status !== 'pending' || new Date(offer.expires_at).getTime() < Date.now()) {
      return json({ error: 'Ta oferta już wygasła.' }, 410);
    }

    // Zajęcie oferty: warunek na status chroni przed podwójnym kliknięciem i przed zadaniem cron
    const { data: claimed } = await db.from('booking_offers')
      .update({ status: action === 'accept' ? 'accepted' : 'rejected' })
      .eq('id', offerId).eq('status', 'pending').select('id');
    if (!claimed?.length) return json({ error: 'Ta oferta już wygasła.' }, 410);

    if (action === 'reject') {
      await callFunction('assign-cleaner', { bookingId: offer.booking_id });
      return json({ ok: true, action: 'rejected' });
    }

    const { data: updated, error: updErr } = await db.from('bookings')
      .update({ cleaner_id: offer.cleaner_id, status: 'assigned' })
      .eq('id', offer.booking_id).eq('status', 'paid').is('cleaner_id', null)
      .select('id, client_id, scheduled_date, scheduled_time, duration_hours, address_snapshot');
    if (updErr) {
      console.error('[accept-offer]', updErr.message);
      await db.from('booking_offers').update({ status: 'pending' }).eq('id', offerId);
      return json({ error: 'Nie udało się przypisać zlecenia. Spróbuj ponownie.', detail: updErr.message }, 500);
    }
    if (!updated?.length) {
      await db.from('booking_offers').update({ status: 'expired' }).eq('id', offerId);
      return json({ error: 'To zlecenie nie jest już dostępne.' }, 409);
    }

    const b = updated[0];
    const [{ data: cleaner }, { data: reviews }] = await Promise.all([
      db.from('profiles').select('full_name, bio').eq('id', offer.cleaner_id).maybeSingle(),
      db.from('reviews').select('score').eq('cleaner_id', offer.cleaner_id),
    ]);
    const n = reviews?.length ?? 0;
    const avg = n ? reviews!.reduce((s: number, r: any) => s + Number(r.score), 0) / n : 0;
    const a = b.address_snapshot ?? {};
    await sendEmail(await emailOf(db, b.client_id), `Sprzątanie potwierdzone: ${dayLabel(b.scheduled_date)}`, '✅ Sprzątanie potwierdzone',
      `${details([['Data', dayLabel(b.scheduled_date)], ['Godzina', String(b.scheduled_time).slice(0, 5)], ['Czas trwania', `${b.duration_hours} h`],
        ['Adres', [a.street, a.district, a.city].filter(Boolean).join(', ')]])}
       <p>Przyjedzie: <strong>${esc(cleaner?.full_name ?? 'nasza sprzątaczka')}</strong>${n ? ` (★ ${avg.toFixed(1)}, opinii: ${n})` : ''}</p>
       ${cleaner?.bio ? `<p style="color:#475569;font-style:italic">„${esc(cleaner.bio)}”</p>` : ''}
       ${button(`${APP_URL}/dashboard`, 'Zobacz zlecenie')}`);

    return json({ ok: true, action: 'accepted', bookingId: b.id });
  } catch (err) {
    console.error('[accept-offer]', err);
    return json({ error: String(err) }, 500);
  }
});
