export const dynamic = 'force-dynamic';
import { redirect } from 'next/navigation';
import { createSupabaseServer } from '../../lib/supabase-server';
import DashboardClient from './DashboardClient';

export default async function DashboardPage() {
  const supabase = createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('id, full_name, role, phone').eq('id', user.id).maybeSingle();
  if (profile?.role === 'cleaner') redirect('/cleaner');

  const [{ data: rows }, { data: addresses }, { data: reviews }] = await Promise.all([
    supabase.from('bookings')
      .select('id, service_type, scheduled_date, scheduled_time, duration_hours, total_price, status, address_snapshot, created_at, cleaner_id')
      .eq('client_id', user.id).order('scheduled_date', { ascending: false }).limit(50),
    supabase.from('client_addresses').select('*').eq('client_id', user.id).order('is_default', { ascending: false }),
    supabase.from('reviews').select('booking_id').eq('client_id', user.id),
  ]);

  // Imiona sprzątaczek z bezpiecznego widoku (bez telefonu)
  const ids = Array.from(new Set((rows ?? []).map(b => b.cleaner_id).filter(Boolean)));
  const { data: team } = ids.length ? await supabase.from('public_cleaners').select('id, full_name').in('id', ids) : { data: [] };
  const bookings = (rows ?? []).map(b => ({ ...b, cleaner: (team ?? []).find(c => c.id === b.cleaner_id) ?? null }));

  return (
    <DashboardClient
      profile={{ full_name: profile?.full_name ?? user.user_metadata?.full_name ?? '' }}
      bookings={bookings}
      addresses={addresses ?? []}
      reviewedIds={(reviews ?? []).map(r => r.booking_id)}
    />
  );
}
