import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import AdminClient from './AdminClient';

export default async function AdminPage() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );

  let bookings = [];
  let cleaners = [];
  let profile = null;
  let users = [];

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect('/login');
    const { data: profileData } = await supabase
      .from('profiles').select('id, full_name, role').eq('id', user.id).single();
    if (!profileData || !['manager', 'owner'].includes(profileData.role)) redirect('/dashboard');
    profile = profileData;
  } catch { redirect('/login'); }

  try {
    const { data } = await supabase.from('bookings').select('*, client:profiles!bookings_client_id_fkey(id,full_name,phone), cleaner:profiles!bookings_cleaner_id_fkey(id,full_name)').order('created_at', { ascending: false }).limit(50);
    bookings = data || [];
  } catch {}

  try {
    const { data } = await supabase.from('profiles').select('*').eq('role', 'cleaner');
    cleaners = data || [];
  } catch {}

  try {
    const { data } = await supabase.from('profiles')
      .select('id, full_name, email, phone, role, created_at')
      .order('created_at', { ascending: false }).limit(500);
    users = data || [];
  } catch {}

  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = new Date().toISOString().slice(0, 7);

  const todayCount = bookings.filter(b => b.scheduled_date === today).length;
  const monthRevenue = bookings
    .filter(b => b.created_at?.startsWith(thisMonth))
    .reduce((sum, b) => sum + (b.total_price || 0), 0);
  const monthPayout = bookings
    .filter(b => b.status === 'completed' && b.created_at?.startsWith(thisMonth))
    .reduce((sum, b) => sum + (b.cleaner_price || 0), 0);
  const monthCommission = monthRevenue * 0.18;

  const stats = { todayCount, monthRevenue, monthPayout, monthCommission };

  return <AdminClient profile={profile} bookings={bookings} cleaners={cleaners} users={users} stats={stats} />;
}
