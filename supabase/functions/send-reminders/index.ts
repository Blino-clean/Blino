/**
 * Supabase Edge Function: send-reminders
 * Runtime: Deno
 *
 * Wysyła SMS przypomnienia dzień przed wizytą.
 * Uruchamiaj codziennie o 18:00 (Supabase Cron lub zewnętrzny scheduler).
 *
 * Wywołanie: POST bez body (lub z { date: 'YYYY-MM-DD' } żeby testować inny dzień)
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

  // Tylko zaufane wywołania serwerowe (cron, webhook, inne funkcje) z kluczem service role.
  // Klucz anon jest publiczny, więc bez tego każdy mógłby wysyłać SMS-y na koszt Blino.
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cronSecret = Deno.env.get('CRON_SECRET');
  const okAuth = (!!serviceKey && req.headers.get('authorization') === `Bearer ${serviceKey}`) ||
    (!!cronSecret && req.headers.get('x-cron-secret') === cronSecret);
  if (!okAuth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Ustal datę jutrzejszą (lub z body jeśli podano)
    let targetDate: string;
    try {
      const body = await req.json().catch(() => ({}));
      targetDate = body.date ?? '';
    } catch {
      targetDate = '';
    }

    if (!targetDate) {
      // Jutro wg czasu Warszawy (nie UTC), żeby cron o dowolnej porze liczył właściwy dzień
      const todayPl = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }); // 'YYYY-MM-DD'
      const d = new Date(`${todayPl}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      targetDate = d.toISOString().split('T')[0];
    }

    console.log(`[send-reminders] Sending reminders for date: ${targetDate}`);

    // Pobierz wszystkie potwierdzone/przypisane wizyty na jutro
    const { data: bookings, error: bookingsErr } = await supabase
      .from('bookings')
      .select(`
        id,
        client_id,
        scheduled_date,
        scheduled_time,
        duration_hours,
        address_snapshot,
        status,
        client:profiles!bookings_client_id_fkey(full_name, phone),
        cleaner:profiles!bookings_cleaner_id_fkey(full_name, phone)
      `)
      .eq('scheduled_date', targetDate)
      .in('status', ['assigned', 'confirmed']);

    if (bookingsErr) {
      console.error('[send-reminders] DB error:', bookingsErr);
      throw bookingsErr;
    }

    if (!bookings?.length) {
      console.log(`[send-reminders] No bookings found for ${targetDate}`);
      return new Response(JSON.stringify({ ok: true, sent: 0, date: targetDate }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[send-reminders] Found ${bookings.length} bookings to remind`);

    const smsUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-sms`;
    const authHeader = `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`;

    let sent = 0;
    const errors: string[] = [];

    for (const booking of bookings) {
      const time = booking.scheduled_time?.substring(0, 5) ?? '?';
      const city = booking.address_snapshot?.city ?? '';
      const street = booking.address_snapshot?.street ?? '';
      const address = [street, city].filter(Boolean).join(', ');

      // SMS do klienta
      const clientPhone = (booking.client as any)?.phone;
      const clientName  = (booking.client as any)?.full_name?.split(' ')[0] ?? 'Kliencie';
      if (clientPhone) {
        const clientMsg = `Blino: Jutro o ${time} przyjedzie do Ciebie sprzątaczka. Adres: ${address}. W razie pytań: blino.pl`;
        try {
          await fetch(smsUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: authHeader },
            body: JSON.stringify({ to: clientPhone, message: clientMsg }),
          });
          sent++;
          console.log(`[send-reminders] ✓ Client SMS → ${clientPhone} (booking ${booking.id})`);
        } catch (e) {
          errors.push(`client:${booking.id}:${String(e)}`);
        }
      }

      // E-mail do klienta (opcjonalnie: wymaga secretów SITE_URL i EMAIL_SERVICE_KEY)
      const siteUrl = Deno.env.get('SITE_URL');
      const emailKey = Deno.env.get('EMAIL_SERVICE_KEY');
      if (siteUrl && emailKey && booking.client_id) {
        try {
          const { data: au } = await supabase.auth.admin.getUserById(booking.client_id);
          const clientEmail = au?.user?.email;
          if (clientEmail) {
            const r = await fetch(`${siteUrl}/api/email`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-service-key': emailKey },
              body: JSON.stringify({
                type: 'booking_reminder',
                data: {
                  email: clientEmail,
                  name: clientName,
                  date: booking.scheduled_date,
                  time,
                  cleanerName: (booking.cleaner as any)?.full_name?.split(' ')[0] ?? '',
                },
              }),
            });
            if (!r.ok) errors.push(`email:${booking.id}:HTTP ${r.status}`);
            else console.log(`[send-reminders] ✓ Client email (booking ${booking.id})`);
          }
        } catch (e) {
          errors.push(`email:${booking.id}:${String(e)}`);
        }
      }

      // SMS do sprzątaczki
      const cleanerPhone = (booking.cleaner as any)?.phone;
      const cleanerName  = (booking.cleaner as any)?.full_name?.split(' ')[0] ?? 'Sprzątaczko';
      if (cleanerPhone) {
        const cleanerMsg = `Blino: Przypomnienie! Jutro o ${time} masz zlecenie. Adres: ${address}. Zaplanuj dojazd z zapasem.`;
        try {
          await fetch(smsUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: authHeader },
            body: JSON.stringify({ to: cleanerPhone, message: cleanerMsg }),
          });
          sent++;
          console.log(`[send-reminders] ✓ Cleaner SMS → ${cleanerPhone} (booking ${booking.id})`);
        } catch (e) {
          errors.push(`cleaner:${booking.id}:${String(e)}`);
        }
      }
    }

    console.log(`[send-reminders] Done. Sent: ${sent}, Errors: ${errors.length}`);

    return new Response(JSON.stringify({
      ok: true,
      date: targetDate,
      bookings: bookings.length,
      sent,
      errors: errors.length > 0 ? errors : undefined,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('[send-reminders] Fatal error:', err);
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
