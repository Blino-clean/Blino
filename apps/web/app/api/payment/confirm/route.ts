export const dynamic = 'force-dynamic';
/**
 * POST /api/payment/confirm  { token }
 * TYLKO tryb testowy: przycisk "Potwierdzam płatność" na /pay/[token].
 * Gdy w Ustawieniach wyłączysz tryb testowy, zlecenie opłaca wyłącznie powiadomienie z Przelewy24 (webhook).
 */
import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '../../../../lib/ratelimit';
import { adminDb, testPaymentsOn, triggerAssign } from '../../../../lib/server';

export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, 'payment-confirm', 10);
  if (limited) return limited;

  const { token } = await req.json().catch(() => ({}));
  if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400 });

  const db = adminDb();
  if (!(await testPaymentsOn(db))) return NextResponse.json({ error: 'Payment required' }, { status: 403 });

  const { data: row } = await db.from('payment_tokens')
    .select('id, booking_id, amount, used, expires_at').eq('token', token).maybeSingle();
  if (!row) return NextResponse.json({ error: 'Invalid token' }, { status: 404 });
  if (row.used) return NextResponse.json({ error: 'Token already used' }, { status: 409 });
  if (new Date(row.expires_at) < new Date()) return NextResponse.json({ error: 'Token expired' }, { status: 410 });

  // Warunki w samym zapisie: zlecenie nadal czeka na płatność i ma tę samą kwotę
  const { data: paid, error } = await db.from('bookings')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', row.booking_id).eq('status', 'pending_payment').eq('total_price', row.amount).select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!paid?.length) return NextResponse.json({ error: 'Booking is not waiting for this payment' }, { status: 409 });

  await db.from('payment_tokens').update({ used: true, used_at: new Date().toISOString() }).eq('id', row.id);
  await triggerAssign(row.booking_id);
  return NextResponse.json({ ok: true });
}
