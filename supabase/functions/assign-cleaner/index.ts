/**
 * Supabase Edge Function: assign-cleaner
 * Runtime: Deno
 *
 * Model "Uber" — oferty do sprzątaczek z 30-minutowym timeoutem.
 *
 * Flow:
 * 1. Pobierz booking + district klienta
 * 2. Znajdź dostępne sprzątaczki (brak konfliktu grafiku, brak blokady)
 * 3. Posortuj: priorytet → ta sama dzielnica → ocena
 * 4. Utwórz ofertę (booking_offers) dla najlepszej sprzątaczki
 * 5. Wyślij email z linkiem do akceptacji (expires_at = +30min)
 * 6. Sprzątaczka akceptuje → booking.status = assigned, email do klienta
 * 7. Sprzątaczka odrzuca lub timeout → wywołaj tę funkcję ponownie (next candidate)
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const APP_URL = Deno.env.get('APP_URL') ?? 'https://blino.pl';
const FROM_EMAIL = 'powiadomienia@blino.pl';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { bookingId } = await req.json();
    if (!bookingId) return new Response(JSON.stringify({ error: 'Missing bookingId' }), { status: 400, headers: corsHeaders });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // ── 1. Pobierz booking ──────────────────────────────────────────────────
    const { data: booking, error: bErr } = await supabase
      .from('bookings')
      .select('id, client_id, status, scheduled_date, scheduled_time, duration_hours, address_snapshot, preferred_cleaner_id, cleaner_id')
      .eq('id', bookingId)
      .single();

    if (bErr || !booking) return new Response(JSON.stringify({ error: 'Booking not found', detail: bErr?.message ?? null, code: bErr?.code ?? null }), { status: 404, headers: corsHeaders });

    // ── Autoryzacja: klucz serwisowy (serwer/cron) albo zalogowany właściciel zlecenia / admin ──
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    let allowed = jwt !== '' && jwt === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!allowed && jwt) {
      const { data: { user } } = await supabase.auth.getUser(jwt);
      if (user) {
        if (user.id === booking.client_id) {
          allowed = true;
        } else {
          const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          allowed = !!prof && ['manager', 'owner'].includes(prof.role);
        }
      }
    }
    if (!allowed) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    if (['assigned', 'confirmed', 'in_progress', 'completed', 'cancelled'].includes(booking.status)) {
      return new Response(JSON.stringify({ ok: true, skipped: true }), { headers: corsHeaders });
    }

    const bookingCity: string = (booking.address_snapshot?.city ?? '').toLowerCase().trim();
    const normD = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[-\s]+/g, ' ').trim();
    const bookingDistrict: string = normD(booking.address_snapshot?.district ?? '');
    const scheduledDate: string = booking.scheduled_date;
    const scheduledTime: string = booking.scheduled_time;
    const durationHours: number = Number(booking.duration_hours);

    const [startH, startM] = scheduledTime.split(':').map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = startMinutes + durationHours * 60;
    const BUFFER = 30;

    // ── 2. Sprzątaczki, które już dostały ofertę dla tego bookingu ─────────
    const { data: existingOffers } = await supabase
      .from('booking_offers')
      .select('cleaner_id, status')
      .eq('booking_id', bookingId);

    const alreadyOffered = new Set((existingOffers ?? []).map((o: any) => o.cleaner_id));

    // ── 3. Aktywne sprzątaczki ─────────────────────────────────────────────
    const { data: allCleaners } = await supabase
      .from('profiles')
      .select('id, full_name, cities, districts, bio, rating, is_active')
      .eq('role', 'cleaner')
      .eq('is_active', true);

    // Tylko sprzątaczki zatwierdzone przez admina (cleaner_profiles.is_verified)
    const { data: verifiedRows } = await supabase
      .from('cleaner_profiles')
      .select('user_id')
      .eq('is_verified', true);
    const verifiedIds = new Set((verifiedRows ?? []).map((r: any) => r.user_id));
    const cleaners = (allCleaners ?? []).filter((c: any) => verifiedIds.has(c.id));

    if (!cleaners.length) {
      console.warn('[assign-cleaner] no active cleaners');
      return new Response(JSON.stringify({ ok: false, reason: 'no_cleaners' }), { headers: corsHeaders });
    }

    const cleanerIds = cleaners.map((c: any) => c.id);

    // ── 4. Konflikty grafiku ───────────────────────────────────────────────
    const { data: busyBookings } = await supabase
      .from('bookings')
      .select('cleaner_id, scheduled_time, duration_hours')
      .eq('scheduled_date', scheduledDate)
      .in('status', ['assigned', 'confirmed', 'in_progress'])
      .in('cleaner_id', cleanerIds)
      .neq('id', bookingId);

    const busyIds = new Set<string>();
    for (const b of busyBookings ?? []) {
      if (!b.cleaner_id) continue;
      const [bH, bM] = (b.scheduled_time as string).split(':').map(Number);
      const bStart = bH * 60 + bM;
      const bEnd = bStart + Number(b.duration_hours) * 60;
      if (startMinutes < bEnd + BUFFER && endMinutes > bStart - BUFFER) busyIds.add(b.cleaner_id);
    }

    // ── 5. Blokady jednorazowe ─────────────────────────────────────────────
    const { data: blocked } = await supabase
      .from('cleaner_unavailability')
      .select('cleaner_id')
      .eq('blocked_date', scheduledDate)
      .in('cleaner_id', cleanerIds);
    const blockedIds = new Set((blocked ?? []).map((r: any) => r.cleaner_id));

    // ── 6. Filtruj i punktuj ───────────────────────────────────────────────
    const candidates = cleaners
      .filter((c: any) =>
        !busyIds.has(c.id) &&
        !blockedIds.has(c.id) &&
        !alreadyOffered.has(c.id)
      )
      .map((c: any) => {
        let score = 0;
        const cDistricts: string[] = (c.districts ?? []).map((d: string) => normD(d));
        const cCities: string[] = (c.cities ?? []).map((ci: string) => ci.toLowerCase());

        // Priorytet 1: ta sama dzielnica
        if (bookingDistrict && cDistricts.includes(bookingDistrict)) score += 10;
        // Priorytet 2: to samo miasto
        if (bookingCity && cCities.includes(bookingCity)) score += 5;
        // Priorytet 3: ocena (0-5 → 0-5 pkt)
        score += Number(c.rating ?? 5.0);

        // Preferred cleaner bonus
        if (booking.preferred_cleaner_id && c.id === booking.preferred_cleaner_id) score += 20;

        return { ...c, score };
      })
      .sort((a: any, b: any) => b.score - a.score);

    if (!candidates.length) {
      console.warn('[assign-cleaner] no more candidates for', bookingId);
      // Zostaw w paid z notatką dla admina
      await supabase.from('bookings').update({
        notes: 'Brak dostępnych sprzątaczek — wymagane ręczne przypisanie',
      }).eq('id', bookingId);
      return new Response(JSON.stringify({ ok: false, reason: 'no_candidates' }), { headers: corsHeaders });
    }

    const winner = candidates[0];
    // Pilne zlecenia (wizyta w ciągu 24h): krótszy czas na odpowiedź, żeby szybciej trafić do kolejnej osoby
    const msUntilVisit = new Date(`${scheduledDate}T${scheduledTime}`).getTime() - Date.now();
    const offerMinutes = msUntilVisit < 24 * 3600 * 1000 ? 15 : 30;
    const expiresAt = new Date(Date.now() + offerMinutes * 60 * 1000).toISOString();

    // ── 7. Utwórz ofertę ──────────────────────────────────────────────────
    const { error: offerErr } = await supabase.from('booking_offers').insert({
      booking_id: bookingId,
      cleaner_id: winner.id,
      status: 'pending',
      expires_at: expiresAt,
    });
    if (offerErr) {
      console.error('[assign-cleaner] offer insert error:', offerErr);
      return new Response(JSON.stringify({ error: offerErr.message }), { status: 500, headers: corsHeaders });
    }

    console.log(`[assign-cleaner] offer created for ${winner.full_name} (score: ${winner.score})`);

    // ── 8. Email do sprzątaczki ───────────────────────────────────────────
    // Pobierz email sprzątaczki z auth.users
    const { data: { user: cleanerUser } } = await supabase.auth.admin.getUserById(winner.id);
    const cleanerEmail = cleanerUser?.email;

    if (cleanerEmail) {
      const addr = booking.address_snapshot;
      const dateStr = new Date(`${scheduledDate}T00:00:00`).toLocaleDateString('pl-PL', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });
      const acceptUrl = `${APP_URL}/cleaner?accept=${bookingId}`;
      const rejectUrl = `${APP_URL}/cleaner?reject=${bookingId}`;

      const html = `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
          <h2 style="color:#2563eb">🧹 Nowe zlecenie dla Ciebie!</h2>
          <p>Cześć <strong>${winner.full_name.split(' ')[0]}</strong>,</p>
          <p>Masz nowe zlecenie do przyjęcia. Masz <strong>${offerMinutes} minut</strong> na odpowiedź.</p>
          <div style="background:#f8fafc;border-radius:12px;padding:20px;margin:20px 0">
            <p style="margin:4px 0"><strong>📅 Data:</strong> ${dateStr}</p>
            <p style="margin:4px 0"><strong>🕐 Godzina:</strong> ${scheduledTime.substring(0, 5)}</p>
            <p style="margin:4px 0"><strong>⏱ Czas trwania:</strong> ${durationHours}h</p>
            <p style="margin:4px 0"><strong>📍 Dzielnica:</strong> ${addr?.district ?? '—'}, ${addr?.city ?? '—'}</p>
          </div>
          <div style="display:flex;gap:12px;margin:24px 0">
            <a href="${acceptUrl}" style="background:#16a34a;color:white;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px">✅ Przyjmuję</a>
            <a href="${rejectUrl}" style="background:#ef4444;color:white;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px">❌ Rezygnuję</a>
          </div>
          <p style="color:#64748b;font-size:13px">Oferta wygasa o ${new Date(expiresAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}. Jeśli nie odpowiesz, zlecenie trafi do innej sprzątaczki.</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
          <p style="color:#94a3b8;font-size:12px">blino — <a href="https://blino.pl">blino.pl</a></p>
        </div>`;

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: cleanerEmail,
          subject: `🧹 Nowe zlecenie ${dateStr} – odpowiedz do ${new Date(expiresAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`,
          html,
        }),
      });
    }

    return new Response(JSON.stringify({ ok: true, cleanerId: winner.id, cleanerName: winner.full_name, expiresAt }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('[assign-cleaner] error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
