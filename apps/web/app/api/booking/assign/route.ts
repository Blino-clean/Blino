export const dynamic = 'force-dynamic';
/** POST /api/booking/assign  { bookingId } — przydział sprzątaczki. Uprawnienia i status sprawdza funkcja assign-cleaner. */
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServer } from '../../../../lib/supabase-server';
import { triggerAssign } from '../../../../lib/server';

export async function POST(req: NextRequest) {
  const sb = createSupabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const { data: { session } } = await sb.auth.getSession();
  if (!user || !session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { bookingId } = await req.json().catch(() => ({}));
  if (!bookingId) return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });

  const r = await triggerAssign(bookingId, session.access_token);
  return NextResponse.json(r.data, { status: r.ok ? 200 : 502 });
}
