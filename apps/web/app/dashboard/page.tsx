// @ts-nocheck
export const dynamic = 'force-dynamic';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { redirect } from 'next/navigation';
import DashboardClient from './DashboardClient';

export default async function DashboardPage() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );

  let profile = null;
  let bookings = [];
  let addresses = [];
  let totalPackageCleanings = 0;

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, full_name, role, phone')
      .eq('id', user.id)
      .single();

    if (profileData) {
      profile = profileData;
      // Sprzątaczki trafiają do swojego panelu
      if (profileData.role === 'cleaner') redirect('/cleaner');
    } else {
      profile = {
        id: user.id,
        full_name: user.user_metadata?.full_name || null,
        role: user.user_metadata?.role || 'client',
        phone: user.user_metadata?.phone || null,
      };
    }
  } catch (e) {
    // redirect() throws — przepuść dalej
    throw e;
  }

  try {
    const { data: { user: bookingUser } } = await supabase.auth.getUser();
    if (bookingUser) {
      const { data: bookingsData } = await supabase
        .from('bookings')
        .select('id, service_type, scheduled_date, scheduled_time, duration_hours, total_price, status, address_snapshot, created_at, supplies_by_cleaner')
        .eq('client_id', bookingUser.id)
        .order('scheduled_date', { ascending: false })
        .limit(20);
      bookings = bookingsData || [];
    }
  } catch {}

  try {
    const { data: addressData } = await supabase
      .from('client_addresses')
      .select('*')
      .order('is_default', { ascending: false });
    addresses = addressData || [];
  } catch {}

  return (
    <DashboardClient
      profile={profile}
      bookings={bookings}
      addresses={addresses}
      packageCleaningsLeft={totalPackageCleanings}
    />
  );
}
