export const dynamic = 'force-dynamic';
/**
 * POST /api/payment/confirm
 * Klient klika "Potwierdzam płatność" na stronie /pay/[token].
 * 1. Rate limit: 10 req/min per IP
 * 2. Waliduje token (istnieje, nie wygasł, nie użyty)
 * 3. Oznacza token jako użyty
 * 4. Ustawia booking.status = 'paid'
 * 5. Triggeruje assign-cleaner Edge Function
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { paymentConfirmRatelimit, getIp, tooManyRequests } from '../../../../lib/ratelimit';

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Rate limit
  const { success } = await paymentConfirmRatelimit.limit(getIp(req));
  if (!success) return tooManyRequests();

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  let token: string | undefined;
  try {
    const body = await req.json() as { token?: string };
    token = body.token;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400 });

  // Pobierz token
  const { data: tokenRow } = await supabaseAdmin
    .from('payment_tokens')
    .select('id, booking_id, amount, used, expires_at')
    .eq('token', token)
    .single();

  if (!tokenRow)       return NextResponse.json({ error: 'Invalid token' },  { status: 404 });
  if (tokenRow.used)   return NextResponse.json({ error: 'Token already used' }, { status: 409 });
  if (new Date(tokenRow.expires_at) < new Date()) {
    return NextResponse.json({ error: 'Token expired' }, { status: 410 });
  }

  // Sprawdź że booking nadal pending
  const { data: booking } = await supabaseAdmin
    .from('bookings')
    .select('id, status, total_price')
    .eq('id', tokenRow.booking_id)
    .single();

  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  if (booking.status !== 'pending_payment') {
    // Już opłacone — idempotentne OK
    return NextResponse.json({ ok: true, bookingId: booking.id });
  }

  // Zwaliduj kwotę
  if (Number(tokenRow.amount) !== Number(booking.total_price)) {
    return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
  }

  // Oznacz token jako użyty
  await supabaseAdmin
    .from('payment_tokens')
    .update({ used: true, used_at: new Date().toISOString() })
    .eq('id', tokenRow.id);

  // Zaktualizuj booking
  await supabaseAdmin
    .from('bookings')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', booking.id);

  // Triggeruj przypisanie sprzątaczki (non-blocking)
  try {
    await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assign-cleaner`,
      {
        method:  'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization:  `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ bookingId: booking.id }),
      }
    );
  } catch (err) {
    console.warn('[confirm] assign-cleaner failed:', err);
  }

  console.log(`[payment/confirm] booking ${booking.id} paid via internal token`);
  return NextResponse.json({ ok: true, bookingId: booking.id });
}
