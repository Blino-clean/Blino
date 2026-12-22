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
import { adminDb, triggerAssign } from '../../../../lib/server';
import { p24ValidateWebhookSign, p24Verify } from '../../../../lib/przelewy24';

export async function POST(req: NextRequest) {
  const db = adminDb();
  let payload: any;

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // 1. Validate signature
  const signOk = p24ValidateWebhookSign(payload);
  if (!signOk) {
    console.error('[P24 webhook] invalid signature', payload?.sessionId);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const {
    sessionId,   // id zlecenia + znacznik próby
    orderId,     // P24 order ID
    amount,      // in grosze
  } = payload;

  if (!sessionId || !orderId || !amount) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
  }

  const bookingId = String(sessionId).slice(0, 36);

  // 2. Zlecenie
  const { data: booking } = await db.from('bookings').select('id, total_price, status').eq('id', bookingId).maybeSingle();
  if (!booking) {
    console.error('[P24 webhook] brak zlecenia', sessionId);
    return NextResponse.json({ ok: true }); // 200, żeby P24 nie ponawiało bez końca
  }
  if (!['pending_payment', 'cancelled'].includes(booking.status)) return NextResponse.json({ ok: true }); // powtórzone powiadomienie

  // 3. Kwota (dla zlecenia, które zdążyło wygasnąć, i tak trzeba potwierdzić wpłatę, żeby ją zwrócić)
  const expected = Math.round(Number(booking.total_price) * 100);
  if (booking.status === 'pending_payment' && amount !== expected) {
    console.error(`[P24 webhook] zła kwota: oczekiwano ${expected}, jest ${amount}`);
    return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
  }

  // 4. Potwierdzenie w P24
  const verified = await p24Verify({ sessionId, orderId, amount });
  if (!verified.ok) {
    console.error('[P24 webhook] verify:', verified.error);
    return NextResponse.json({ error: 'Verification failed' }, { status: 502 });
  }

  // 5. Zapis: opłacone albo (gdy zlecenie jest już anulowane) zwrot do wykonania w panelu admina
  const paid = { p24_order_id: orderId, paid_at: new Date().toISOString() };
  const { error } = booking.status === 'cancelled'
    ? await db.from('bookings').update({ ...paid, refund_amount: amount / 100, refund_status: 'pending' }).eq('id', bookingId)
    : await db.from('bookings').update({ ...paid, status: 'paid' }).eq('id', bookingId).eq('status', 'pending_payment');
  if (error) {
    console.error('[P24 webhook] zapis:', error);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }
  if (booking.status === 'cancelled') return NextResponse.json({ ok: true });

  // 6. Szukanie sprzątaczki (gdy się nie uda, ponowi cron)
  await triggerAssign(bookingId);

  return NextResponse.json({ ok: true });
}
