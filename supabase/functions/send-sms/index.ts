/**
 * send-sms — SMS przez SMSAPI.pl. Tylko wywołania serwerowe (każdy SMS kosztuje).
 *   { to, message }        prosty SMS
 *   { bookingId, event }   event: assigned | in_progress | completed | cancelled
 *
 * Sekrety: SMSAPI_TOKEN (bez niego działa tryb testowy: tylko log), SMSAPI_FROM (zatwierdzona nazwa nadawcy).
 * Treści idą bez polskich znaków i emoji: jeden taki znak skraca SMS ze 160 do 70 znaków i podwaja koszt.
 */
import { adminDb, corsHeaders, getCaller, json } from '../_shared/common.ts';

const plain = (s: string) =>
  s.replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-').replace(/[„”]/g, '"').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller?.server) return json({ error: 'Unauthorized' }, 401);
  try {
    const body = await req.json();
    if (body.to && body.message) return json(await sendSms(body.to, body.message));
    if (!body.bookingId || !body.event) return json({ error: 'Missing bookingId or event' }, 400);

    const db = adminDb();
    const { data: b } = await db.from('bookings')
      .select('client_id, cleaner_id, scheduled_date, scheduled_time, duration_hours, address_snapshot').eq('id', body.bookingId).maybeSingle();
    if (!b) return json({ error: 'Booking not found' }, 404);
    const { data: people } = await db.from('profiles').select('id, full_name, phone').in('id', [b.client_id, b.cleaner_id].filter(Boolean));
    const client = people?.find((p: any) => p.id === b.client_id);
    const cleaner = people?.find((p: any) => p.id === b.cleaner_id);

    const [, month, day] = String(b.scheduled_date).split('-');
    const when = `${day}.${month} o ${String(b.scheduled_time).slice(0, 5)}`;
    const place = [b.address_snapshot?.street, b.address_snapshot?.city].filter(Boolean).join(', ');
    const name = String(cleaner?.full_name ?? '').split(' ')[0];

    const messages: Record<string, [string | null | undefined, string][]> = {
      assigned: [
        [client?.phone, `Blino: sprzatanie ${when} potwierdzone. Przyjedzie ${name || 'nasza sprzataczka'}. Szczegoly: blino.pl`],
        [cleaner?.phone, `Blino: masz zlecenie ${when}, ${b.duration_hours}h, ${place}. Szczegoly: blino.pl/cleaner`],
      ],
      in_progress: [[client?.phone, `Blino: sprzatanie wlasnie sie zaczelo. Przewidywany czas: ${b.duration_hours}h.`]],
      completed: [[client?.phone, 'Blino: sprzatanie zakonczone. Ocen je w aplikacji: blino.pl/dashboard']],
      cancelled: [
        [client?.phone, `Blino: zlecenie ${when} zostalo odwolane. Pytania: kontakt@blino.pl`],
        [cleaner?.phone, `Blino: zlecenie ${when} (${place}) zostalo odwolane. Nie przyjezdzaj.`],
      ],
    };
    const results = [];
    for (const [to, text] of messages[body.event] ?? []) if (to) results.push(await sendSms(to, text));
    return json({ ok: true, sent: results.filter((r) => r.ok).length, results });
  } catch (err) {
    console.error('[send-sms]', err);
    return json({ error: String(err) }, 500);
  }
});

async function sendSms(to: string, text: string): Promise<{ ok: boolean; test?: boolean; error?: string }> {
  const phone = normalizePhone(to);
  const message = plain(text);
  if (!phone) return { ok: false, error: 'invalid_phone' };

  const token = Deno.env.get('SMSAPI_TOKEN');
  if (!token) {
    console.log(`[send-sms] TRYB TESTOWY → ${phone}: ${message}`);
    return { ok: true, test: true };
  }
  const params = new URLSearchParams({ to: phone, message, format: 'json' });
  const from = Deno.env.get('SMSAPI_FROM');
  if (from) params.set('from', from);
  const res = await fetch('https://api.smsapi.pl/sms.do', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || out.error) {
    console.error('[send-sms] SMSAPI:', JSON.stringify(out));
    return { ok: false, error: String(out.message ?? out.error ?? res.status) };
  }
  return { ok: true };
}

function normalizePhone(v: string): string | null {
  const p = v.replace(/\D/g, '').replace(/^00/, '');
  if (/^48\d{9}$/.test(p)) return p;
  if (/^0?\d{9}$/.test(p)) return '48' + p.slice(-9);
  return null;
}
