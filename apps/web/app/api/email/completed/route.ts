export const dynamic = 'force-dynamic';
/** POST /api/email/completed  { bookingId } — mail do klienta po sprzątaniu. Woła sprzątaczka z tego zlecenia (lub admin). */
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServer } from '../../../../lib/supabase-server';
import { adminDb } from '../../../../lib/server';
import { sendEmail } from '../../../../lib/email';
import { serviceLabel } from '../../../../lib/services';

export async function POST(req: NextRequest) {
  const { data: { user } } = await createSupabaseServer().auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { bookingId } = await req.json().catch(() => ({}));
  if (!bookingId) return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });

  const db = adminDb();
  const { data: b } = await db.from('bookings')
    .select('client_id, cleaner_id, status, service_type, scheduled_date, address_snapshot').eq('id', bookingId).maybeSingle();
  if (!b) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (b.cleaner_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (b.status !== 'completed') return NextResponse.json({ error: `Status: ${b.status}` }, { status: 409 });

  const { data } = await db.auth.admin.getUserById(b.client_id);
  if (!data?.user?.email) return NextResponse.json({ error: 'No email' }, { status: 404 });

  const ok = await sendEmail(data.user.email, {
    subject: 'Sprzątanie zakończone', title: '✅ Sprzątanie zakończone',
    name: data.user.user_metadata?.full_name?.split(' ')[0],
    text: 'Mamy nadzieję, że wszystko jest tak, jak trzeba. Oceń proszę sprzątanie, to dla nas ważne.',
    rows: [['Usługa', serviceLabel(b.service_type)], ['Data', b.scheduled_date],
      ['Adres', [b.address_snapshot?.street, b.address_snapshot?.city].filter(Boolean).join(', ')]],
    button: { href: 'https://blino.pl/dashboard', label: 'Oceń sprzątanie' },
  });
  return NextResponse.json({ ok }, { status: ok ? 200 : 502 });
}
