/**
 * Supabase Edge Function: expire-offers
 * Runtime: Deno
 *
 * Obsługuje oferty, na które sprzątaczka nie odpowiedziała w terminie:
 *   1. oznacza przeterminowane oferty (status 'pending', expires_at < teraz) jako 'expired',
 *   2. wywołuje assign-cleaner, żeby zaproponować zlecenie kolejnej sprzątaczce,
 *   3. gdy nikogo już nie ma (lub termin wizyty minął), wysyła alert e-mail do właściciela.
 *
 * Uruchamiaj co 5 minut (patrz blino_schema_cron_offers.sql).
 * Wymaga: Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
 * Opcjonalnie (Secrets): RESEND_API_KEY, ADMIN_ALERT_EMAIL
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const DONE_STATUSES = ['assigned', 'confirmed', 'in_progress', 'completed', 'cancelled', 'refunded'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cronSecret = Deno.env.get('CRON_SECRET');
  const okAuth = (!!serviceKey && req.headers.get('authorization') === `Bearer ${serviceKey}`) ||
    (!!cronSecret && req.headers.get('x-cron-secret') === cronSecret);
  if (!okAuth) {
    return json({ error: 'Unauthorized' }, 401);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // 1. Przeterminowane oferty
    const { data: stale, error: staleErr } = await supabase
      .from('booking_offers')
      .select('id, booking_id')
      .eq('status', 'pending')
      .lt('expires_at', new Date().toISOString());
    if (staleErr) throw staleErr;

    const bookingIds = new Set<string>();
    let expired = 0;
    for (const o of stale ?? []) {
      // .eq('status','pending') chroni przed wyścigiem z akceptacją w tej samej chwili
      const { data: upd } = await supabase
        .from('booking_offers')
        .update({ status: 'expired' })
        .eq('id', o.id)
        .eq('status', 'pending')
        .select('id');
      if (upd?.length) {
        expired++;
        bookingIds.add(o.booking_id);
      }
    }

    // 2. Kolejna sprzątaczka dla każdego bookingu
    const alerts: string[] = [];
    let reassigned = 0;
    for (const bookingId of bookingIds) {
      const { data: booking } = await supabase
        .from('bookings')
        .select('id, status, scheduled_date, scheduled_time, address_snapshot')
        .eq('id', bookingId)
        .single();
      if (!booking || DONE_STATUSES.includes(booking.status)) continue;

      const label = `${booking.scheduled_date} ${String(booking.scheduled_time).slice(0, 5)}, ${booking.address_snapshot?.district ?? ''} ${booking.address_snapshot?.city ?? ''}`.trim();

      const start = new Date(`${booking.scheduled_date}T${booking.scheduled_time}`).getTime();
      if (start < Date.now() - 12 * 3600 * 1000) {
        // Termin już minął (czas serwera może różnić się o kilka godzin od Warszawy, stąd margines 12h)
        alerts.push(`${label} (termin minął, brak przypisania) [${bookingId}]`);
        continue;
      }

      const res = await fetch(`${supabaseUrl}/functions/v1/assign-cleaner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
        body: JSON.stringify({ bookingId }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.ok === false) {
        alerts.push(`${label} (brak kolejnych kandydatek: ${out.reason ?? 'nieznany powód'}) [${bookingId}]`);
      } else {
        reassigned++;
      }
    }

    // 3. Alert do właściciela
    const resendKey = Deno.env.get('RESEND_API_KEY');
    const adminEmail = Deno.env.get('ADMIN_ALERT_EMAIL');
    if (alerts.length && resendKey && adminEmail) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'blino <powiadomienia@blino.pl>',
          to: adminEmail,
          subject: `Blino: ${alerts.length} zleceń wymaga ręcznego przypisania`,
          html: `<p>Żadna sprzątaczka nie przyjęła tych zleceń:</p><ul>${alerts.map(a => `<li>${a}</li>`).join('')}</ul><p>Przypisz ręcznie w panelu admina.</p>`,
        }),
      }).catch((e) => console.error('[expire-offers] alert email failed:', e));
    }

    console.log(`[expire-offers] expired=${expired} reassigned=${reassigned} alerts=${alerts.length}`);
    return json({ ok: true, expired, reassigned, alerts: alerts.length });
  } catch (err) {
    console.error('[expire-offers] fatal:', err);
    return json({ ok: false, error: String(err) }, 500);
  }
});
