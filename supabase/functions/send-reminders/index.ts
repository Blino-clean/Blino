/**
 * send-reminders — cron codziennie o 18:00 (nagłówek x-cron-secret).
 * Dzień przed wizytą wysyła SMS i e-mail do klienta oraz do sprzątaczki.
 * Do testów można podać { date: 'YYYY-MM-DD' }.
 */
import { adminDb, APP_URL, button, callFunction, corsHeaders, dayLabel, details, emailOf, getCaller, json, sendEmail } from '../_shared/common.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller?.server) return json({ error: 'Unauthorized' }, 401);
  try {
    const body = await req.json().catch(() => ({}));
    let date: string = body?.date ?? '';
    if (!date) { // jutro wg czasu Warszawy
      const d = new Date(`${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
    }

    const db = adminDb();
    const { data: bookings, error } = await db.from('bookings')
      .select('id, client_id, cleaner_id, scheduled_date, scheduled_time, duration_hours, address_snapshot')
      .eq('scheduled_date', date).in('status', ['assigned', 'confirmed']);
    if (error) throw error;

    const ids = [...new Set((bookings ?? []).flatMap((b: any) => [b.client_id, b.cleaner_id]).filter(Boolean))];
    const { data: people } = ids.length ? await db.from('profiles').select('id, full_name, phone').in('id', ids) : { data: [] };
    const who = (id: string) => (people ?? []).find((p: any) => p.id === id);

    let sms = 0, emails = 0;
    for (const b of bookings ?? []) {
      const time = String(b.scheduled_time).slice(0, 5);
      const address = [b.address_snapshot?.street, b.address_snapshot?.city].filter(Boolean).join(', ');
      const info = details([['Data', dayLabel(b.scheduled_date)], ['Godzina', time], ['Czas trwania', `${b.duration_hours} h`], ['Adres', address]]);
      const jobs: [string, string, string, string][] = [
        [b.client_id, `Blino: jutro o ${time} przyjedzie do Ciebie sprzataczka. Adres: ${address}.`, 'Jutro masz sprzątanie', '/dashboard'],
        [b.cleaner_id, `Blino: jutro o ${time} masz zlecenie. Adres: ${address}. Zaplanuj dojazd z zapasem.`, 'Jutro masz zlecenie', '/cleaner'],
      ];
      for (const [id, text, title, path] of jobs) {
        const phone = who(id)?.phone;
        if (phone && (await callFunction('send-sms', { to: phone, message: text })).data?.ok) sms++;
        if (await sendEmail(await emailOf(db, id), `${title}, ${time}`, `⏰ ${title}`, `${info}${button(`${APP_URL}${path}`, 'Zobacz szczegóły')}`)) emails++;
      }
    }
    return json({ ok: true, date, bookings: bookings?.length ?? 0, sms, emails });
  } catch (err) {
    console.error('[send-reminders]', err);
    return json({ ok: false, error: String(err) }, 500);
  }
});
