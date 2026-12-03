/**
 * Supabase Edge Function: assign-cleaner
 * Runtime: Deno
 *
 * Algorytm przypisywania sprzątaczki do bookingu:
 * 1. Pobierz booking (data, godzina, czas trwania, miasto)
 * 2. Pobierz wszystkie aktywne sprzątaczki
 * 3. Odfiltruj te z konfliktem w grafiku (inna usługa tego samego dnia +/- czas trwania)
 * 4. Odfiltruj te z blokadą na ten dzień (urlop itp.)
 * 5. Odfiltruj te niedostępne w ten dzień tygodnia / o tej godzinie
 * 6. Jeśli jest preferowana sprzątaczka → weź ją (jeśli dostępna)
 * 7. Punktuj pozostałe: miasto +3, ocena +1 za każdy punkt, ostatnio przypisana -1
 * 8. Przypisz najlepszą → ustaw booking.cleaner_id + status = 'assigned'
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { bookingId } = await req.json();
    if (!bookingId) {
      return new Response(JSON.stringify({ error: 'Missing bookingId' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // ── 1. Pobierz booking ──────────────────────────────────────────────────
    const { data: booking, error: bookingErr } = await supabase
      .from('bookings')
      .select('id, status, scheduled_date, scheduled_time, duration_hours, address_snapshot, preferred_cleaner_id, cleaner_id')
      .eq('id', bookingId)
      .single();

    if (bookingErr || !booking) {
      console.error('[assign-cleaner] booking not found', bookingErr);
      return new Response(JSON.stringify({ error: 'Booking not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Już przypisane — idempotentnie OK
    if (booking.cleaner_id && booking.status !== 'paid') {
      console.log(`[assign-cleaner] booking ${bookingId} already assigned`);
      return new Response(JSON.stringify({ ok: true, already: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bookingCity: string = (booking.address_snapshot?.city ?? '').toLowerCase().trim();
    const scheduledDate: string = booking.scheduled_date;      // 'YYYY-MM-DD'
    const scheduledTime: string = booking.scheduled_time;      // 'HH:MM'
    const durationHours: number = Number(booking.duration_hours);

    // Oblicz dzień tygodnia (0=Niedziela .. 6=Sobota)
    const dateObj = new Date(`${scheduledDate}T00:00:00`);
    const dayOfWeek = dateObj.getDay(); // 0–6

    // Godzina start i koniec jako minuty od północy
    const [startH, startM] = scheduledTime.split(':').map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes   = startMinutes + durationHours * 60;

    // ── 2. Pobierz aktywne sprzątaczki ─────────────────────────────────────
    const { data: cleaners } = await supabase
      .from('profiles')
      .select('id, full_name, city, avg_rating, last_assigned_at')
      .eq('role', 'cleaner')
      .eq('is_active', true);

    if (!cleaners?.length) {
      console.warn('[assign-cleaner] no active cleaners found');
      await supabase.from('bookings')
        .update({ status: 'paid', notes: 'Brak dostępnych sprzątaczek — wymagane ręczne przypisanie' })
        .eq('id', bookingId);
      return new Response(JSON.stringify({ ok: false, reason: 'no_cleaners' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const cleanerIds = cleaners.map((c: any) => c.id);

    // ── 3. Konflikty w grafiku ──────────────────────────────────────────────
    // Sprzątaczka jest zajęta jeśli ma INNE przypisane/potwierdzone/w_toku booking tego samego dnia
    // który nakłada się z naszym oknem czasowym
    const { data: busyBookings } = await supabase
      .from('bookings')
      .select('cleaner_id, scheduled_time, duration_hours')
      .eq('scheduled_date', scheduledDate)
      .in('status', ['assigned', 'confirmed', 'in_progress'])
      .in('cleaner_id', cleanerIds)
      .neq('id', bookingId);

    const busyCleanerIds = new Set<string>();
    for (const b of busyBookings ?? []) {
      if (!b.cleaner_id) continue;
      const [bH, bM] = (b.scheduled_time as string).split(':').map(Number);
      const bStart = bH * 60 + bM;
      const bEnd   = bStart + Number(b.duration_hours) * 60;
      // Sprawdź nakładanie się okien (z 30-minutowym buforem na dojazd)
      const BUFFER = 30;
      if (startMinutes < bEnd + BUFFER && endMinutes > bStart - BUFFER) {
        busyCleanerIds.add(b.cleaner_id);
      }
    }

    // ── 4. Blokady jednorazowe ──────────────────────────────────────────────
    const { data: blockedRows } = await supabase
      .from('cleaner_unavailability')
      .select('cleaner_id')
      .eq('blocked_date', scheduledDate)
      .in('cleaner_id', cleanerIds);

    const blockedCleanerIds = new Set<string>(
      (blockedRows ?? []).map((r: any) => r.cleaner_id)
    );

    // ── 5. Sprawdź dostępność tygodniową ───────────────────────────────────
    const { data: availRows } = await supabase
      .from('cleaner_availability')
      .select('cleaner_id, start_time, end_time')
      .eq('day_of_week', dayOfWeek)
      .in('cleaner_id', cleanerIds);

    // Sprzątaczki które NIE mają wpisu dostępności na ten dzień tygodnia
    // Jeśli tabela dostępności jest pusta (nie uzupełniona), zakładamy dostępność wszystkich
    const availMap = new Map<string, { start: number; end: number }>();
    for (const a of availRows ?? []) {
      const [aH, aM] = (a.start_time as string).split(':').map(Number);
      const [eH, eM] = (a.end_time   as string).split(':').map(Number);
      availMap.set(a.cleaner_id, { start: aH * 60 + aM, end: eH * 60 + eM });
    }

    const unavailBySchedule = new Set<string>();
    // Tylko jeśli tabela jest uzupełniona — sprawdzamy dostępność
    if (availMap.size > 0) {
      for (const c of cleaners) {
        const avail = availMap.get(c.id);
        if (!avail) {
          // Brak wpisu na ten dzień = niedostępna
          unavailBySchedule.add(c.id);
        } else if (startMinutes < avail.start || endMinutes > avail.end) {
          // Poza godzinami dostępności
          unavailBySchedule.add(c.id);
        }
      }
    }

    // ── 6. Filtruj dostępnych ───────────────────────────────────────────────
    const available = cleaners.filter((c: any) =>
      !busyCleanerIds.has(c.id) &&
      !blockedCleanerIds.has(c.id) &&
      !unavailBySchedule.has(c.id)
    );

    if (!available.length) {
      console.warn('[assign-cleaner] no available cleaners for', scheduledDate, scheduledTime);
      await supabase.from('bookings')
        .update({
          status: 'paid',
          notes: `Brak dostępnych sprzątaczek na ${scheduledDate} ${scheduledTime} — wymagane ręczne przypisanie`,
        })
        .eq('id', bookingId);
      return new Response(JSON.stringify({ ok: false, reason: 'none_available' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── 7. Preferowana sprzątaczka ─────────────────────────────────────────
    if (booking.preferred_cleaner_id) {
      const preferred = available.find((c: any) => c.id === booking.preferred_cleaner_id);
      if (preferred) {
        console.log(`[assign-cleaner] using preferred cleaner: ${preferred.full_name}`);
        await assignCleaner(supabase, bookingId, preferred.id);
        fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-sms`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
          body: JSON.stringify({ bookingId, event: 'assigned' }),
        }).catch(() => {});
        return new Response(JSON.stringify({ ok: true, cleanerId: preferred.id, reason: 'preferred' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      // Preferowana niedostępna — kontynuuj z algorytmem
      console.log(`[assign-cleaner] preferred cleaner unavailable, using algorithm`);
    }

    // ── 8. Scoring ─────────────────────────────────────────────────────────
    // Punkty:
    //   +3 → to samo miasto co klient
    //   +0..+5 → średnia ocena (avg_rating 0–5 → 0–5 pkt)
    //   -1 → przypisana w ciągu ostatnich 24h (wyrównanie obciążenia)
    //   +0 → jeśli nigdy nie była przypisana (nowa sprzątaczka → priorytet)

    const now = Date.now();
    const scored = available.map((c: any) => {
      let score = 0;

      // Miasto
      if ((c.city ?? '').toLowerCase().trim() === bookingCity) score += 3;

      // Ocena
      if (c.avg_rating != null) score += Number(c.avg_rating);

      // Ostatnie przypisanie
      if (c.last_assigned_at) {
        const lastMs = new Date(c.last_assigned_at).getTime();
        const hoursSince = (now - lastMs) / 1000 / 3600;
        if (hoursSince < 24) score -= 1;    // przypisana ostatnio — lekka kara
        if (hoursSince > 7 * 24) score += 1; // dawno nie miała — mały bonus
      } else {
        score += 2; // Nowa sprzątaczka — bonus na start
      }

      return { ...c, score };
    });

    // Sortuj: najwyższy score, remis → sortuj po nazwie (deterministyczne)
    scored.sort((a: any, b: any) =>
      b.score !== a.score
        ? b.score - a.score
        : (a.full_name ?? '').localeCompare(b.full_name ?? '')
    );

    const winner = scored[0];
    console.log(`[assign-cleaner] winner: ${winner.full_name} (score: ${winner.score})`);
    console.log(`[assign-cleaner] all candidates:`, scored.map((c: any) => `${c.full_name}=${c.score}`).join(', '));

    await assignCleaner(supabase, bookingId, winner.id);

    // Wyślij SMS do klienta i sprzątaczki (non-blocking)
    fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-sms`, {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:  `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
      },
      body: JSON.stringify({ bookingId, event: 'assigned' }),
    }).catch(err => console.warn('[assign-cleaner] send-sms failed:', err));

    return new Response(
      JSON.stringify({ ok: true, cleanerId: winner.id, cleanerName: winner.full_name, score: winner.score }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    console.error('[assign-cleaner] unexpected error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// ── Helper ──────────────────────────────────────────────────────────────────

async function assignCleaner(supabase: any, bookingId: string, cleanerId: string) {
  const { error } = await supabase
    .from('bookings')
    .update({
      cleaner_id:        cleanerId,
      status:            'assigned',
      assigned_at:       new Date().toISOString(),
    })
    .eq('id', bookingId);

  if (error) {
    console.error('[assign-cleaner] failed to assign:', error);
    throw error;
  }

  // Zaktualizuj last_assigned_at na profilu sprzątaczki
  await supabase
    .from('profiles')
    .update({ last_assigned_at: new Date().toISOString() })
    .eq('id', cleanerId);

  console.log(`[assign-cleaner] assigned cleaner ${cleanerId} to booking ${bookingId}`);
}
