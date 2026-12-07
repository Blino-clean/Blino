import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = 'blino <powiadomienia@blino.pl>';

export async function POST(req: NextRequest) {
  const { booking_id } = await req.json();
  if (!booking_id) return NextResponse.json({ error: 'No booking_id' }, { status: 400 });
  if (!RESEND_API_KEY) return NextResponse.json({ error: 'No API key' }, { status: 500 });

  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: booking } = await admin
    .from('bookings')
    .select('id, client_id, scheduled_date, scheduled_time, address_snapshot, service_type')
    .eq('id', booking_id)
    .single();

  if (!booking) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: { user: clientUser } } = await admin.auth.admin.getUserById(booking.client_id);
  const email = clientUser?.email;
  const name = clientUser?.user_metadata?.full_name?.split(' ')[0] ?? 'Kliencie';
  if (!email) return NextResponse.json({ error: 'No email' }, { status: 404 });

  const addr = booking.address_snapshot
    ? `${booking.address_snapshot.street}, ${booking.address_snapshot.city}`
    : '';
  const serviceLabels: Record<string, string> = {
    standard: 'Standardowe', deep: 'Gruntowne',
    airbnb: 'Airbnb', move_in_out: 'Po przeprowadzce',
  };
  const serviceLabel = serviceLabels[booking.service_type] ?? booking.service_type;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#16a34a">✅ Sprzątanie ukończone!</h2>
      <p>Cześć <strong>${name}</strong>,</p>
      <p>Twoje sprzątanie zostało ukończone. Mamy nadzieję, że wszystko wyszło perfekcyjnie!</p>
      <table style="width:100%;border-collapse:collapse;margin:20px 0">
        <tr><td style="padding:8px;color:#64748b">🧹 Usługa:</td><td style="padding:8px"><strong>${serviceLabel}</strong></td></tr>
        <tr><td style="padding:8px;color:#64748b">📅 Data:</td><td style="padding:8px"><strong>${booking.scheduled_date}</strong></td></tr>
        <tr><td style="padding:8px;color:#64748b">📍 Adres:</td><td style="padding:8px"><strong>${addr}</strong></td></tr>
      </table>
      <p style="color:#64748b;font-size:14px">Jak nam poszło? Zostaw opinię w aplikacji — to bardzo nam pomaga! ⭐</p>
      <a href="https://blino.pl/dashboard" style="display:inline-block;background:#2563eb;color:white;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;margin:12px 0">Oceń sprzątanie →</a>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
      <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
    </div>`;

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM_EMAIL, to: email, subject: '✅ Sprzątanie ukończone – blino', html }),
  });

  return NextResponse.json({ ok: true });
}
