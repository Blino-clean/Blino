export const dynamic = 'force-dynamic';
/**
 * POST /api/email  { type: 'booking_confirmed' | 'booking_cancelled', bookingId }
 * Wysyła do zalogowanego klienta mail o JEGO zleceniu. Treść i adres pochodzą z bazy, nie z przeglądarki,
 * więc nie da się tędy wysłać dowolnej wiadomości z domeny blino.pl.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServer } from '../../../lib/supabase-server';
import { rateLimit } from '../../../lib/ratelimit';
import { sendEmail } from '../../../lib/email';
import { serviceLabel } from '../../../lib/services';

export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, 'email', 10);
  if (limited) return limited;

  const supabase = createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { type, bookingId } = await req.json().catch(() => ({}));
  if (!bookingId || !['booking_confirmed', 'booking_cancelled'].includes(type)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }

  const { data: b } = await supabase.from('bookings')
    .select('service_type, scheduled_date, scheduled_time, total_price, status, address_snapshot, cancel_fee, refund_amount')
    .eq('id', bookingId).eq('client_id', user.id).maybeSingle();
  if (!b) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const cancelled = type === 'booking_cancelled';
  if (cancelled ? b.status !== 'cancelled' : ['pending_payment', 'cancelled'].includes(b.status)) {
    return NextResponse.json({ error: `Status: ${b.status}` }, { status: 409 });
  }

  const zl = (n: unknown) => (Number(n) > 0 ? `${Number(n).toFixed(2)} zł` : '');
  const a = b.address_snapshot ?? {};
  const rows: [string, unknown][] = [
    ['Usługa', serviceLabel(b.service_type)], ['Data', b.scheduled_date], ['Godzina', String(b.scheduled_time).slice(0, 5)],
    ['Adres', [a.street, a.city].filter(Boolean).join(', ')],
  ];
  const name = user.user_metadata?.full_name?.split(' ')[0];
  const ok = await sendEmail(user.email, cancelled ? {
    subject: 'Zamówienie anulowane', title: 'Zamówienie anulowane', name,
    text: 'Twoje zamówienie zostało anulowane.',
    rows: [...rows, ['Opłata za anulowanie', zl(b.cancel_fee)], ['Zwrot', zl(b.refund_amount)]],
    button: { href: 'https://blino.pl/booking/new', label: 'Zamów ponownie' },
  } : {
    subject: 'Zamówienie przyjęte', title: '✅ Zamówienie przyjęte', name,
    text: 'Szukamy teraz dla Ciebie sprzątaczki. Gdy ktoś przyjmie zlecenie, dostaniesz potwierdzenie.',
    rows: [...rows, ['Kwota', zl(b.total_price)]],
    button: { href: 'https://blino.pl/dashboard', label: 'Zobacz zamówienie' },
  });
  return NextResponse.json({ ok }, { status: ok ? 200 : 502 });
}
