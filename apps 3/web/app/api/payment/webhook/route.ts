// @ts-nocheck
export const dynamic = 'force-dynamic';
/**
 * POST /api/payment/webhook
 * Called by Przelewy24 after a payment is completed or failed.
 *
 * Flow:
 * 1. Validate webhook signature (p24ValidateWebhookSign)
 * 2. Call p24Verify to confirm the amount with P24
 * 3. Update booking status: pending_payment → paid
 * 4. Trigger cleaner assignment (Edge Function or inline logic)
 * 5. Return 200 OK — P24 retries on any other status
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { p24ValidateWebhookSign, p24Verify } from '../../../../lib/przelewy24';

export async function POST(req: NextRequest) {
  // Use service-role key so we can write to Supabase bypassing RLS
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  let payload: any;

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // 1. Validate signature
  const signOk = p24ValidateWebhookSign(payload);
  if (!signOk) {
    console.error('[P24 webhook] invalid signature', payload);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const {
    sessionId,   // = bookingId
    orderId,     // P24 order ID
    amount,      // in grosze
  } = payload;

  if (!sessionId || !orderId || !amount) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
  }

  // 2. Fetch booking
  const { data: booking, error: bookingErr } = await supabaseAdmin
    .from('bookings')
    .select('id, total_price, status')
    .eq('id', sessionId)
    .single();

  if (bookingErr || !booking) {
    console.error('[P24 webhook] booking not found', sessionId);
    // Still return 200 so P24 doesn't keep retrying an invalid booking
    return NextResponse.json({ ok: true });
  }

  if (booking.status !== 'pending_payment') {
    // Already processed (P24 sometimes sends duplicate webhooks)
    return NextResponse.json({ ok: true });
  }

  // 3. Verify amount matches what we expect
  const expectedGrosze = Math.round(booking.total_price * 100);
  if (amount !== expectedGrosze) {
    console.error(`[P24 webhook] amount mismatch: expected ${expectedGrosze}, got ${amount}`);
    return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
  }

  // 4. Verify with P24 API
  const verifyResult = await p24Verify({ sessionId, orderId, amount });
  if (!verifyResult.ok) {
    console.error('[P24 webhook] verify failed:', 'Verification failed');
    return NextResponse.json({ error: 'Verification failed' }, { status: 502 });
  }

  // 5. Mark booking as paid
  const { error: updateErr } = await supabaseAdmin
    .from('bookings')
    .update({
      status:        'paid',
      p24_order_id:  orderId,
      paid_at:       new Date().toISOString(),
    })
    .eq('id', sessionId);

  if (updateErr) {
    console.error('[P24 webhook] DB update failed:', updateErr);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }

  console.log(`[P24 webhook] booking ${sessionId} marked as paid (P24 order ${orderId})`);

  // 6. Trigger cleaner assignment Edge Function (non-blocking)
  //    The Edge Function listens for bookings with status = 'paid' and assigns a cleaner.
  //    We call it explicitly here so assignment is immediate, not on a cron.
  try {
    const fnUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assign-cleaner`;
    await fetch(fnUrl, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        Authorization:   `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({ bookingId: sessionId }),
    });
  } catch (err) {
    // Non-fatal — assignment can be retried by admin or a cron
    console.warn('[P24 webhook] assign-cleaner call failed:', err);
  }

  return NextResponse.json({ ok: true });
}
