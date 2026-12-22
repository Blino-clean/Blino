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
    const { data: rows, error: bErr } = await supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(500);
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

  // Liczby z bieżącego miesiąca (wg daty wizyty, czas warszawski): tylko opłacone zlecenia i opłaty za odwołanie
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
  const [y, m] = today.split('-').map(Number);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const [{ data: monthRows }, { data: soldPackages }] = await Promise.all([
    supabase.from('bookings').select('status, total_price, cleaner_price, cancel_fee, scheduled_date')
      .gte('scheduled_date', `${today.slice(0, 7)}-01`).lt('scheduled_date', nextMonth).limit(5000),
    supabase.from('client_packages').select('total_paid').gte('purchased_at', `${today.slice(0, 7)}-01`).limit(5000),
  ]);
  const earned = (monthRows ?? []).filter(b => !['pending_payment', 'refunded'].includes(b.status));
  const sum = (list: any[], value: (b: any) => unknown) => list.reduce((s, b) => s + Number(value(b) || 0), 0);
  const monthRevenue = sum(earned, b => (b.status === 'cancelled' ? b.cancel_fee : b.total_price));
  const monthPayout = sum(earned, b => b.cleaner_price);
  const stats = {
    todayCount: earned.filter(b => b.scheduled_date === today && b.status !== 'cancelled').length,
    monthRevenue,
    monthPayout,
    monthCommission: monthRevenue - monthPayout,
    packagesSold: sum(soldPackages ?? [], p => p.total_paid),
  };

  return <AdminClient profile={profile} bookings={bookings} cleaners={cleaners} users={users} stats={stats} />;
}
