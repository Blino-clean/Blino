export const dynamic = 'force-dynamic';
/**
 * GET /api/payment/info?token=...
 * Dane do strony płatności /pay/[token]. Token jest sekretem — bez niego nic nie zwraca.
 * (Tabela payment_tokens nie jest już publicznie czytelna.)
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  if (!UUID.test(token)) return NextResponse.json({ error: 'Invalid token' }, { status: 400 });

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: row } = await supabaseAdmin
    .from('payment_tokens')
    .select('amount, expires_at, used, booking_id')
    .eq('token', token)
    .maybeSingle();
  if (!row) return NextResponse.json({ error: 'Invalid token' }, { status: 404 });

  const { data: b } = await supabaseAdmin
    .from('bookings')
    .select('service_type, scheduled_date, scheduled_time, duration_hours, address_snapshot, client_id')
    .eq('id', row.booking_id)
    .maybeSingle();

  let clientName: string | null = null;
  if (b?.client_id) {
    const { data: p } = await supabaseAdmin.from('profiles').select('full_name').eq('id', b.client_id).maybeSingle();
    clientName = p?.full_name ?? null;
  }

  return NextResponse.json({
    amount: row.amount,
    expires_at: row.expires_at,
    used: row.used,
    booking: b ? {
      service_type: b.service_type,
      scheduled_date: b.scheduled_date,
      scheduled_time: b.scheduled_time,
      duration_hours: b.duration_hours,
      address_snapshot: b.address_snapshot,
      client: { full_name: clientName },
    } : null,
  });
}
