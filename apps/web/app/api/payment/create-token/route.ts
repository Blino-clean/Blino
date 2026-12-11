export const dynamic = 'force-dynamic';
/**
 * POST /api/payment/create-token
 * Tworzy jednorazowy token płatniczy dla bookingu.
 * Wywołuje admin lub automatycznie po złożeniu zamówienia.
 *
 * Body: { bookingId: string }
 * Returns: { paymentUrl: string, token: string }
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: NextRequest) {
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { bookingId } = await req.json();
  if (!bookingId) return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });

  // Sprawdź booking
  const { data: booking, error: bookingErr } = await supabaseAdmin
    .from('bookings')
    .select('id, total_price, status')
    .eq('id', bookingId)
    .single();

  if (bookingErr) console.error('[create-token] booking query:', bookingErr.message, bookingErr.code);
  if (!booking) {
    const hint = bookingErr?.message ? ` (${bookingErr.message})` : '';
    return NextResponse.json({ error: `Booking not found${hint}` }, { status: 404 });
  }
  if (booking.status !== 'pending_payment') {
    return NextResponse.json({ error: `Status: ${booking.status}` }, { status: 400 });
  }

  // Usuń stary token jeśli istnieje (regeneracja)
  await supabaseAdmin.from('payment_tokens').delete().eq('booking_id', bookingId);

  // Stwórz nowy token
  const { data: tokenRow } = await supabaseAdmin
    .from('payment_tokens')
    .insert({
      booking_id: bookingId,
      amount:     booking.total_price,
    })
    .select('token')
    .single();

  if (!tokenRow) return NextResponse.json({ error: 'Failed to create token' }, { status: 500 });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const paymentUrl = `${appUrl}/pay/${tokenRow.token}`;

  return NextResponse.json({ paymentUrl, token: tokenRow.token });
}
