/**
 * Supabase Edge Function: send-sms
 * Runtime: Deno
 *
 * Wysyła SMS przez SMSAPI.pl
 * Wywoływana przez: assign-cleaner, Database Webhook (zmiana statusu)
 *
 * Body:
 *   { to: string, message: string }                     — prosty SMS
 *   { bookingId: string, event: BookingEvent }          — SMS na podstawie eventu
 *
 * Env vars (ustaw w Supabase Dashboard → Edge Functions → Secrets):
 *   SMSAPI_TOKEN   — token OAuth z panelu SMSAPI.pl
 *   SMSAPI_FROM    — nazwa nadawcy (maks 11 znaków, zatwierdzona w SMSAPI)
 *                    np. "Blino" — wymaga wcześniejszej weryfikacji w panelu
 *                    jeśli nie masz zatwierdzonej nazwy, usuń pole `from` z requestu
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type BookingEvent =
  | 'assigned'       // sprzątaczka przypisana → SMS do klienta + do sprzątaczki
  | 'confirmed'      // sprzątaczka potwierdziła → SMS do klienta
  | 'in_progress'    // sprzątanie się zaczęło → SMS do klienta
  | 'completed'      // zakończone → SMS do klienta z prośbą o opinię
  | 'cancelled';     // anulowane → SMS do klienta

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Tylko zaufane wywołania serwerowe (cron, webhook, inne funkcje) z kluczem service role.
  // Klucz anon jest publiczny, więc bez tego każdy mógłby wysyłać SMS-y na koszt Blino.
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey || req.headers.get('authorization') !== `Bearer ${serviceKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();

    // ── Tryb prosty: { to, message } ─────────────────────────────────────
    if (body.to && body.message) {
      const result = await sendSms(body.to, body.message);
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Tryb booking event: { bookingId, event } ──────────────────────────
    if (!body.bookingId || !body.event) {
      return new Response(JSON.stringify({ error: 'Missing bookingId or event' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Pobierz dane bookingu z profilami klienta i sprzątaczki
    const { data: booking, error } = await supabase
      .from('bookings')
      .select(`
        id, service_type, scheduled_date, scheduled_time, duration_hours,
        total_price, cleaner_price, status, address_snapshot,
        client:profiles!bookings_client_id_fkey(full_name, phone),
        cleaner:profiles!bookings_cleaner_id_fkey(full_name, phone)
      `)
      .eq('id', body.bookingId)
      .single();

    if (error || !booking) {
      console.error('[send-sms] booking not found:', error);
      return new Response(JSON.stringify({ error: 'Booking not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const event: BookingEvent = body.event;
    const results: any[] = [];

    const clientPhone  = (booking.client as any)?.phone;
    const cleanerPhone = (booking.cleaner as any)?.phone;
    const clientName   = (booking.client as any)?.full_name?.split(' ')[0] ?? 'Kliencie';
    const cleanerName  = (booking.cleaner as any)?.full_name?.split(' ')[0] ?? 'Sprzątaczko';

    const date = formatDate(booking.scheduled_date);
    const time = booking.scheduled_time?.slice(0, 5) ?? '';
    const addr = booking.address_snapshot
      ? `${booking.address_snapshot.street}, ${booking.address_snapshot.city}`
      : '';

    // ── Generuj wiadomości na podstawie eventu ────────────────────────────

    if (event === 'assigned') {
      // → Klient: sprzątaczka przypisana
      if (clientPhone) {
        const msg = `Blino: Cześć ${clientName}! Twoje sprzątanie ${date} o ${time} zostało potwierdzone. Sprzątaczka: ${(booking.cleaner as any)?.full_name ?? '—'}. Do zobaczenia! 🧹`;
        results.push(await sendSms(clientPhone, msg));
      }

      // → Sprzątaczka: nowe zlecenie
      if (cleanerPhone) {
        const msg = `Blino: Nowe zlecenie! ${date} o ${time}, ${booking.duration_hours}h. Adres: ${addr}. Zaakceptuj w aplikacji: https://blino.pl/jobs`;
        results.push(await sendSms(cleanerPhone, msg));
      }
    }

    else if (event === 'confirmed') {
      // → Klient: sprzątaczka potwierdziła, będzie o czasie
      if (clientPhone) {
        const msg = `Blino: ${clientName}, Twoja sprzątaczka ${(booking.cleaner as any)?.full_name} potwierdziła wizytę ${date} o ${time}. Będzie punktualnie! 👍`;
        results.push(await sendSms(clientPhone, msg));
      }
    }

    else if (event === 'in_progress') {
      // → Klient: sprzątanie się zaczęło
      if (clientPhone) {
        const msg = `Blino: Sprzątanie u Ciebie właśnie się zaczęło! Przewidywany czas: ${booking.duration_hours}h. W razie pytań zadzwoń bezpośrednio do sprzątaczki. 🧹`;
        results.push(await sendSms(clientPhone, msg));
      }
    }

    else if (event === 'completed') {
      // → Klient: zakończone + prośba o opinię
      if (clientPhone) {
        const msg = `Blino: Gotowe! Sprzątanie zakończone. Mamy nadzieję, że jesteś zadowolony/a 😊 Wystaw opinię w aplikacji: https://blino.pl/dashboard — dziękujemy!`;
        results.push(await sendSms(clientPhone, msg));
      }
    }

    else if (event === 'cancelled') {
      // → Klient: anulowane
      if (clientPhone) {
        const msg = `Blino: Niestety, zlecenie na ${date} o ${time} zostało anulowane. Skontaktuj się z nami jeśli masz pytania: kontakt@blino.pl`;
        results.push(await sendSms(clientPhone, msg));
      }
      // → Sprzątaczka: zlecenie odwołane
      if (cleanerPhone) {
        const msg = `Blino: Zlecenie ${date} o ${time} zostało anulowane przez klienta. Sprawdź aplikację.`;
        results.push(await sendSms(cleanerPhone, msg));
      }
    }

    console.log(`[send-sms] event=${event} bookingId=${body.bookingId} sent=${results.length}`);

    return new Response(JSON.stringify({ ok: true, sent: results.length, results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('[send-sms] error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// ── SMSAPI helper ──────────────────────────────────────────────────────────

async function sendSms(to: string, message: string) {
  const token = Deno.env.get('SMSAPI_TOKEN');
  const from  = Deno.env.get('SMSAPI_FROM') ?? 'Blino';

  if (!token) {
    // W trybie testowym — tylko loguj, nie wysyłaj
    console.log(`[send-sms] TEST MODE — would send to ${to}: ${message}`);
    return { ok: true, test: true, to, message };
  }

  // Normalizuj numer — SMSAPI oczekuje formatu 48XXXXXXXXX (bez +)
  const normalized = normalizePhone(to);
  if (!normalized) {
    console.warn(`[send-sms] invalid phone: ${to}`);
    return { ok: false, error: 'invalid_phone', to };
  }

  const params = new URLSearchParams({
    access_token: token,
    to:           normalized,
    message:      message,
    from:         from,
    encoding:     'utf-8',
    format:       'json',
  });

  const res = await fetch('https://api.smsapi.pl/sms.do', {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    params.toString(),
  });

  const json = await res.json();
  console.log(`[send-sms] SMSAPI response for ${normalized}:`, JSON.stringify(json));

  if (json.error || json.invalid_numbers) {
    return { ok: false, error: json.message ?? json.error, to: normalized };
  }

  return { ok: true, to: normalized, messageId: json.list?.[0]?.id };
}

function normalizePhone(phone: string): string | null {
  // Usuń białe znaki i myślniki
  let p = phone.replace(/[\s\-]/g, '');

  // +48XXXXXXXXX → 48XXXXXXXXX
  if (p.startsWith('+')) p = p.slice(1);

  // 48XXXXXXXXX (11 cyfr) — OK
  if (/^48\d{9}$/.test(p)) return p;

  // 0XXXXXXXXX (10 cyfr z zerem) → 48XXXXXXXXX
  if (/^0\d{9}$/.test(p)) return '48' + p.slice(1);

  // XXXXXXXXX (9 cyfr — polskie bez kierunkowego) → 48XXXXXXXXX
  if (/^\d{9}$/.test(p)) return '48' + p;

  return null;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pl-PL', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
}
