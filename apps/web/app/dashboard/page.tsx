// @ts-nocheck
import { redirect } from 'next/navigation';
import { createSupabaseServer, getUser } from '../../lib/supabase-server';
import DashboardClient from './DashboardClient';

export default async function DashboardPage() {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (profile?.role !== 'client') redirect('/');

  const supabase = createSupabaseServer();

  // Pobierz rezerwacje klienta
  const { data: bookings } = await supabase
    .from('bookings')
    .select(`
      id, service_type, scheduled_date, scheduled_time, duration_hours,
      total_price, status, address_snapshot, created_at,
      cleaner:profiles!bookings_cleaner_id_fkey(full_name, phone)
    `)
    .eq('client_id', user.id)
    .order('scheduled_date', { ascending: false })
    .limit(20);

  // Pobierz adresy
  const { data: addresses } = await supabase
    .from('addresses')
    .select('*')
    .eq('user_id', user.id)
    .order('is_default', { ascending: false });

  // Pobierz saldo pakietów
  const { data: packageSummary } = await supabase
    .from('v_client_package_summary')
    .select('remaining, package_name')
    .eq('client_id', user.id)
    .eq('status', 'active');

  const totalPackageCleanings = (packageSummary ?? []).reduce(
    (sum: number, p: any) => sum + (p.remaining ?? 0), 0
  );

  return (
    <DashboardClient
      profile={profile}
      bookings={bookings ?? []}
      addresses={addresses ?? []}
      packageCleaningsLeft={totalPackageCleanings}
    />
  );
}
