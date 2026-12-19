/**
 * Supabase Edge Function: accept-offer
 * Runtime: Deno
 *
 * Wywoływana gdy sprzątaczka akceptuje lub odrzuca ofertę.
 * Parametry: { offerId, action: 'accept' | 'reject' }
 *
 * Accept flow:
 * 1. Sprawdź ofertę (pending, nie expired)
 * 2. Ustaw offer.status = 'accepted'
 * 3. Ustaw booking.cleaner_id, booking.status = 'assigned'
 * 4. Wszystkie inne pending oferty dla tego bookingu → 'expired'
 * 5. Email do klienta z potwierdzeniem + dane sprzątaczki
 *
 * Reject flow:
 * 1. Ustaw offer.status = 'rejected'
 * 2. Wywołaj assign-cleaner dla następnego kandydata
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const APP_URL = Deno.env.get('APP_URL') ?? 'https://blino.pl';
const FROM_EMAIL = 'powiadomienia@blino.pl';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { offerId, action } = await req.json();
    if (!offerId || !['accept', 'reject'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Missing offerId or invalid action' }), { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(
      SUPABASE_URL,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // ── Pobierz ofertę ─────────────────────────────────────────────────────
    const { data: offer, error: offerErr } = await supabase
      .from('booking_offers')
      .select('id, booking_id, cleaner_id, status, expires_at')
      .eq('id', offerId)
      .single();

    if (offerErr || !offer) return new Response(JSON.stringify({ error: 'Offer not found' }), { status: 404, headers: corsHeaders });
    if (offer.status !== 'pending') return new Response(JSON.stringify({ error: 'Offer no longer pending', status: offer.status }), { status: 409, headers: corsHeaders });
    if (new Date(offer.expires_at) < new Date()) {
      await supabase.from('booking_offers').update({ status: 'expired' }).eq('id', offerId);
      return new Response(JSON.stringify({ error: 'Offer expired' }), { status: 410, headers: corsHeaders });
    }

    // ── REJECT ─────────────────────────────────────────────────────────────
    if (action === 'reject') {
      await supabase.from('booking_offers').update({ status: 'rejected' }).eq('id', offerId);

      // Wywołaj assign-cleaner dla kolejnego kandydata
      await fetch(`${SUPABASE_URL}/functions/v1/assign-cleaner`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        },
        body: JSON.stringify({ bookingId: offer.booking_id }),
      });

      return new Response(JSON.stringify({ ok: true, action: 'rejected' }), { headers: corsHeaders });
    }

    // ── ACCEPT ─────────────────────────────────────────────────────────────

    // 1. Oznacz ofertę jako accepted
    await supabase.from('booking_offers').update({ status: 'accepted' }).eq('id', offerId);

    // 2. Wszystkie inne pending oferty dla tego bookingu → expired
    await supabase.from('booking_offers')
      .update({ status: 'expired' })
      .eq('booking_id', offer.booking_id)
      .eq('status', 'pending')
      .neq('id', offerId);

    // 3. Zaktualizuj booking
    const { data: upd, error: updErr } = await supabase.from('bookings')
      .update({ cleaner_id: offer.cleaner_id, status: 'assigned' })
      .eq('id', offer.booking_id)
      .select('id');
    if (updErr || !upd?.length) {
      console.error('[accept-offer] booking update failed:', updErr?.message, offer.booking_id);
      // Cofnij oznaczenie oferty, żeby sprzątaczka mogła spróbować ponownie
      await supabase.from('booking_offers').update({ status: 'pending' }).eq('id', offerId);
      return new Response(JSON.stringify({ error: 'Nie udało się przypisać zlecenia', detail: updErr?.message ?? 'brak wiersza' }), { status: 500, headers: corsHeaders });
    }

    // 4. Pobierz dane do emaila
    const { data: booking } = await supabase
      .from('bookings')
      .select('id, scheduled_date, scheduled_time, duration_hours, address_snapshot, client_id')
      .eq('id', offer.booking_id)
      .single();

    const { data: cleanerProfile } = await supabase
      .from('profiles')
      .select('id, full_name, bio, rating')
      .eq('id', offer.cleaner_id)
      .single();

    // 5. Email do klienta
    if (booking) {
      const { data: { user: clientUser } } = await supabase.auth.admin.getUserById(booking.client_id);
      const clientEmail = clientUser?.email;

      if (clientEmail) {
        const addr = booking.address_snapshot ?? {};
        const dateStr = new Date(`${booking.scheduled_date}T00:00:00`).toLocaleDateString('pl-PL', {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
        });
        const cleanerName = cleanerProfile?.full_name ?? 'Twoja sprzątaczka';
        const cleanerBio = cleanerProfile?.bio ?? '';
        const cleanerRating = cleanerProfile?.rating ?? 5.0;
        const stars = '★'.repeat(Math.round(cleanerRating)) + '☆'.repeat(5 - Math.round(cleanerRating));

        const html = `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
            <div style="background:#2563eb;border-radius:16px 16px 0 0;padding:32px 24px;text-align:center">
              <h1 style="color:white;margin:0;font-size:24px">✅ Sprzątanie potwierdzone!</h1>
            </div>
            <div style="background:#f8fafc;padding:24px;border-radius:0 0 16px 16px">
              <p style="font-size:16px;color:#1e293b">Twoje zlecenie zostało przyjęte. Oto szczegóły:</p>

              <div style="background:white;border-radius:12px;padding:20px;margin:16px 0;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
                <p style="margin:4px 0;color:#334155"><strong>📅 Data:</strong> ${dateStr}</p>
                <p style="margin:4px 0;color:#334155"><strong>🕐 Godzina:</strong> ${(booking.scheduled_time ?? '').substring(0, 5)}</p>
                <p style="margin:4px 0;color:#334155"><strong>⏱ Czas trwania:</strong> ${booking.duration_hours}h</p>
                <p style="margin:4px 0;color:#334155"><strong>📍 Adres:</strong> ${addr.street ?? ''}, ${addr.district ? addr.district + ', ' : ''}${addr.city ?? ''}</p>
              </div>

              <div style="background:white;border-radius:12px;padding:20px;margin:16px 0;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
                <p style="margin:0 0 8px 0;font-weight:600;color:#1e293b;font-size:16px">🧹 Twoja sprzątaczka</p>
                <p style="margin:4px 0;color:#334155;font-size:18px;font-weight:600">${cleanerName}</p>
                <p style="margin:4px 0;color:#f59e0b;font-size:16px">${stars} <span style="color:#64748b;font-size:13px">${cleanerRating.toFixed(1)}/5.0</span></p>
                ${cleanerBio ? `<p style="margin:12px 0 0;color:#475569;font-style:italic">"${cleanerBio}"</p>` : ''}
              </div>

              <div style="text-align:center;margin:24px 0">
                <a href="${APP_URL}/dashboard" style="background:#2563eb;color:white;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">Zobacz swoje zlecenie →</a>
              </div>

              <p style="color:#94a3b8;font-size:13px;text-align:center">Masz pytania? Napisz do nas na <a href="mailto:pomoc@blino.pl">pomoc@blino.pl</a></p>
            </div>
            <p style="color:#cbd5e1;font-size:12px;text-align:center;margin-top:16px">blino — <a href="https://blino.pl">blino.pl</a></p>
          </div>`;

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: FROM_EMAIL,
            to: clientEmail,
            subject: `✅ Sprzątanie potwierdzone – ${dateStr}`,
            html,
          }),
        });
      }
    }

    return new Response(JSON.stringify({ ok: true, action: 'accepted', bookingId: offer.booking_id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('[accept-offer] error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
