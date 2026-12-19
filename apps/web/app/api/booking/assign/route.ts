export const dynamic = 'force-dynamic';
/**
 * POST /api/booking/assign   body: { bookingId }
 * Uruchamia przydział sprzątaczki (Edge Function assign-cleaner) dla opłaconego zlecenia.
 * Wołać może właściciel zlecenia (np. po użyciu pakietu) albo administrator.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseServer } from '../../../../lib/supabase-server';

export async function POST(req: NextRequest) {
  const sb = createSupabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const { data: { session } } = await sb.auth.getSession();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let bookingId: string | undefined;
  try { bookingId = (await req.json()).bookingId; } catch {}
  if (!bookingId) return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: booking, error: bErr } = await admin
    .from('bookings').select('id, client_id, status').eq('id', bookingId).maybeSingle();
  if (!booking) return NextResponse.json({ error: `Booking not found (${bErr?.message ?? 'brak wiersza'}; id ${String(bookingId).slice(0, 8)})` }, { status: 404 });

  if (booking.client_id !== user.id) {
    const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (!prof || !['manager', 'owner'].includes(prof.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }
  if (booking.status !== 'paid') {
    return NextResponse.json({ error: `Status: ${booking.status}` }, { status: 400 });
  }

  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assign-cleaner`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({ bookingId }),
    });
    const out = await res.json().catch(() => ({}));
    return NextResponse.json(res.ok ? out : { ...out, error: `${out?.error ?? 'assign failed'}${out?.detail ? ' (' + out.detail + ')' : ''}` }, { status: res.ok ? 200 : 502 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'assign failed' }, { status: 502 });
  }
}
