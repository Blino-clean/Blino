/**
 * assign-cleaner  { bookingId, silent? }
 * Szuka sprzątaczki dla OPŁACONEGO zlecenia i wysyła jej ofertę (15 min, gdy wizyta w ciągu 24 h; inaczej 30 min).
 *
 * Warunki twarde: zatwierdzona i aktywna, obsługuje dzielnicę, pracuje w tym dniu i godzinach (grafik tygodniowy),
 * nie ma urlopu ani innego zlecenia (z 30 min zapasu) i nie dostała jeszcze oferty na to zlecenie.
 * Sprzątaczka bez wybranych dzielnic albo bez ustawionego grafiku jest traktowana jako dostępna wszędzie / zawsze.
 * Kolejność: wybrana przez klienta, potem najwyższa ocena.
 *
 * Woła: serwer/cron, właściciel zlecenia albo administrator.
 */
import { adminDb, alertAdmin, APP_URL, button, corsHeaders, dayLabel, details, emailOf, esc, getCaller, hourLabel, json, sendEmail, warsawMs } from '../_shared/common.ts';

const BUFFER = 30;
const norm = (v: unknown) =>
  String(v ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\s]+/g, ' ').trim();
const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { bookingId, silent } = await req.json();
    if (!bookingId) return json({ error: 'Missing bookingId' }, 400);

    const caller = await getCaller(req);
    if (!caller) return json({ error: 'Unauthorized' }, 401);

    const db = adminDb();
    const { data: b, error: bErr } = await db.from('bookings')
      .select('id, client_id, status, scheduled_date, scheduled_time, duration_hours, address_snapshot, preferred_cleaner_id')
      .eq('id', bookingId).single();
    if (bErr || !b) return json({ error: 'Booking not found', detail: bErr?.message ?? null }, 404);
    if (!caller.server && !caller.isAdmin && caller.id !== b.client_id) return json({ error: 'Forbidden' }, 403);

    // Bez zapłaty nie ma przydziału
    if (b.status !== 'paid') return json({ ok: true, skipped: true, status: b.status });
    const startMs = warsawMs(b.scheduled_date, b.scheduled_time);
    if (startMs < Date.now()) return json({ ok: false, reason: 'past' });

    const { data: offers } = await db.from('booking_offers').select('cleaner_id, status, expires_at').eq('booking_id', bookingId);
    if ((offers ?? []).some((o: any) => o.status === 'pending' && new Date(o.expires_at).getTime() > Date.now())) {
      return json({ ok: true, skipped: true, reason: 'offer_pending' });
    }
    const alreadyOffered = new Set((offers ?? []).map((o: any) => o.cleaner_id));

    const [{ data: profiles }, { data: verified }, { data: schedule }, { data: leave }, { data: jobs }] = await Promise.all([
      db.from('profiles').select('id, full_name, districts, rating').eq('role', 'cleaner').eq('is_active', true),
      db.from('cleaner_profiles').select('user_id').eq('is_verified', true),
      db.from('cleaner_availability').select('cleaner_id, day_of_week, start_time, end_time'),
      db.from('cleaner_unavailability').select('cleaner_id').eq('blocked_date', b.scheduled_date),
      db.from('bookings').select('cleaner_id, scheduled_time, duration_hours').eq('scheduled_date', b.scheduled_date)
        .in('status', ['assigned', 'confirmed', 'in_progress']).neq('id', bookingId),
    ]);

    const start = minutes(b.scheduled_time);
    const end = start + Number(b.duration_hours) * 60;
    const weekday = new Date(`${b.scheduled_date}T12:00:00Z`).getUTCDay(); // 0 = niedziela, jak w cleaner_availability
    const district = norm(b.address_snapshot?.district);
    const verifiedIds = new Set((verified ?? []).map((r: any) => r.user_id));
    const onLeave = new Set((leave ?? []).map((r: any) => r.cleaner_id));
    const busy = new Set((jobs ?? []).filter((j: any) => {
      const s = minutes(j.scheduled_time);
      return start < s + Number(j.duration_hours) * 60 + BUFFER && end > s - BUFFER;
    }).map((j: any) => j.cleaner_id));

    const servesDistrict = (c: any) => !district || !c.districts?.length || c.districts.some((d: string) => norm(d) === district);
    const worksThen = (id: string) => {
      const mine = (schedule ?? []).filter((r: any) => r.cleaner_id === id);
      return !mine.length || mine.some((r: any) => r.day_of_week === weekday && minutes(r.start_time) <= start && minutes(r.end_time) >= end);
    };

    const candidates = (profiles ?? [])
      .filter((c: any) => verifiedIds.has(c.id) && !onLeave.has(c.id) && !busy.has(c.id) && !alreadyOffered.has(c.id)
        && servesDistrict(c) && worksThen(c.id))
      .map((c: any) => ({ ...c, score: Number(c.rating ?? 5) + (c.id === b.preferred_cleaner_id ? 100 : 0) }))
      .sort((x: any, y: any) => y.score - x.score);

    const when: [string, unknown][] = [
      ['Data', dayLabel(b.scheduled_date)], ['Godzina', String(b.scheduled_time).slice(0, 5)],
      ['Czas trwania', `${b.duration_hours} h`],
      ['Dzielnica', [b.address_snapshot?.district, b.address_snapshot?.city].filter(Boolean).join(', ')],
    ];

    if (!candidates.length) {
      console.warn('[assign-cleaner] brak kandydatek:', bookingId);
      if (!silent && (caller.server || !caller.isAdmin)) {
        await alertAdmin('Zlecenie bez sprzątaczki', `<p>Nikt nie jest dostępny dla tego zlecenia. Przydziel kogoś ręcznie.</p>${details(when)}${button(`${APP_URL}/admin`, 'Otwórz panel admina')}`);
      }
      return json({ ok: false, reason: 'no_candidates' });
    }

    const winner = candidates[0];
    const offerMinutes = startMs - Date.now() < 24 * 3600 * 1000 ? 15 : 30;
    const expiresAt = new Date(Date.now() + offerMinutes * 60 * 1000).toISOString();

    await db.from('booking_offers').update({ status: 'expired' }).eq('booking_id', bookingId).eq('status', 'pending');
    const { error: offerErr } = await db.from('booking_offers')
      .insert({ booking_id: bookingId, cleaner_id: winner.id, status: 'pending', expires_at: expiresAt });
    if (offerErr) {
      if (offerErr.code === '23505') return json({ ok: true, skipped: true, reason: 'offer_pending' });
      return json({ error: offerErr.message }, 500);
    }

    const deadline = hourLabel(expiresAt);
    await sendEmail(await emailOf(db, winner.id), `Nowe zlecenie, odpowiedz do ${deadline}`, '🧹 Nowe zlecenie dla Ciebie',
      `<p>Cześć ${esc(String(winner.full_name ?? '').split(' ')[0])}, masz <strong>${offerMinutes} minut</strong> na odpowiedź (do ${deadline}).</p>
       ${details(when)}
       ${button(`${APP_URL}/cleaner?accept=${bookingId}`, 'Przyjmuję')}${button(`${APP_URL}/cleaner?reject=${bookingId}`, 'Rezygnuję', '#64748b')}
       <p style="color:#64748b;font-size:13px">Jeśli nie odpowiesz, zlecenie trafi do innej osoby.</p>`);

    return json({ ok: true, cleanerId: winner.id, expiresAt });
  } catch (err) {
    console.error('[assign-cleaner]', err);
    return json({ error: String(err) }, 500);
  }
});
