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
    // Bez osadzania relacji (nazwy kluczy obcych bywają różne) — imiona dociągamy osobno
    const { data: rows, error: bErr } = await supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(100);
    if (bErr) console.error('[admin] bookings error:', bErr.message);
    const list = rows || [];
    const ids = Array.from(new Set(list.flatMap((b: any) => [b.client_id, b.cleaner_id]).filter(Boolean)));
    let people: Record<string, any> = {};
    if (ids.length) {
      const { data: ppl } = await supabase.from('profiles').select('id, full_name, phone').in('id', ids);
      (ppl || []).forEach((p: any) => { people[p.id] = p; });
    }
    bookings = list.map((b: any) => ({ ...b, client: people[b.client_id] ?? null, cleaner: b.cleaner_id ? (people[b.cleaner_id] ?? null) : null }));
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
