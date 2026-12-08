// @ts-nocheck
export const dynamic = 'force-dynamic';
/**
 * POST /api/payment/create
 * Body: { bookingId: string }
 *
 * 1. Loads booking from Supabase (validates it belongs to the caller)
 * 2. Calls p24Register to get a redirect URL
 * 3. Saves the P24 token on the booking row
 * 4. Returns { redirectUrl } — frontend redirects the user there
 */

import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { p24Register } from '../../../../lib/przelewy24';
import { paymentRatelimit, getIp, tooManyRequests } from '../../../../lib/ratelimit';

export async function POST(req: NextRequest) {
  // Rate limit: 5 requests per minute per IP
  const { success } = await paymentRatelimit.limit(getIp(req));
  if (!success) return tooManyRequests();

  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );

  // Auth
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { bookingId } = await req.json();
  if (!bookingId) return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });

  // Fetch booking — must belong to this user and be pending payment
  const { data: booking, error: bookingErr } = await supabase
    .from('bookings')
    .select('id, total_price, status, service_type, duration_hours, client_id, client:profiles!bookings_client_id_fkey(full_name, phone)')
    .eq('id', bookingId)
    .eq('client_id', user.id)
    .single();

  if (bookingErr || !booking) {
    return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  }

  if (booking.status !== 'pending_payment') {
    return NextResponse.json({ error: `Booking already has status: ${booking.status}` }, { status: 400 });
  }

  // Service label for description
  const serviceLabels: Record<string, string> = {
    standard:    'sprzątanie standardowe',
    deep:        'sprzątanie gruntowne',
    airbnb:      'sprzątanie Airbnb',
    move_in_out: 'sprzątanie przeprowadzkowe',
  };
  const serviceLabel = serviceLabels[booking.service_type] ?? booking.service_type;
  const description  = `Blino — ${serviceLabel} ${booking.duration_hours}h`;

  // Amount in grosze
  const amountGrosze = Math.round(booking.total_price * 100);

  const result = await p24Register({
    bookingId: booking.id,
    amount:    amountGrosze,
    description,
    email:     user.email!,
    clientName: (booking.client as any)?.full_name ?? user.email!,
    phone:      (booking.client as any)?.phone ?? undefined,
  });

  if (!result.ok) {
    console.error('[P24] register failed:', 'Payment registration failed');
    return NextResponse.json({ error: 'Payment provider error' }, { status: 502 });
  }

  // Save token on booking so we can reference it later
  await supabase
    .from('bookings')
    .update({ p24_token: result.token })
    .eq('id', bookingId);

  return NextResponse.json({ redirectUrl: result.redirectUrl });
}
