/**
 * Supabase Edge Function: booking-status-webhook
 * Runtime: Deno
 *
 * Wywoływana przez Supabase Database Webhook po UPDATE na tabeli bookings.
 * Payload ma format Supabase Webhook: { type, table, record, old_record }
 *
 * Triggeruje send-sms na podstawie zmiany statusu.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Statusy które triggerują SMS (assigned obsługuje assign-cleaner bezpośrednio)
const SMS_EVENTS: Record<string, string> = {
  confirmed:   'confirmed',
  in_progress: 'in_progress',
  completed:   'completed',
  cancelled:   'cancelled',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const payload = await req.json();

    // Supabase Webhook payload format
    const { type, record, old_record } = payload;

    if (type !== 'UPDATE' || !record) {
      return new Response(JSON.stringify({ ok: true, skipped: 'not_update' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const newStatus = record.status;
    const oldStatus = old_record?.status;

    // Pomiń jeśli status nie zmienił się
    if (newStatus === oldStatus) {
      return new Response(JSON.stringify({ ok: true, skipped: 'status_unchanged' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const event = SMS_EVENTS[newStatus];
    if (!event) {
      return new Response(JSON.stringify({ ok: true, skipped: `no_sms_for_status_${newStatus}` }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[booking-status-webhook] booking=${record.id} ${oldStatus} → ${newStatus} → sending SMS event=${event}`);

    // Wywołaj send-sms
    const smsRes = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-sms`,
      {
        method:  'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization:  `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        },
        body: JSON.stringify({ bookingId: record.id, event }),
      }
    );

    const smsJson = await smsRes.json();
    console.log(`[booking-status-webhook] send-sms result:`, JSON.stringify(smsJson));

    return new Response(JSON.stringify({ ok: true, event, sms: smsJson }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('[booking-status-webhook] error:', err);
    // Zawsze zwróć 200 — Supabase ponawia przy błędach
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
