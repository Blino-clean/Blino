// @ts-nocheck
import { redirect } from 'next/navigation';
import { createSupabaseServer, getUser } from '../../lib/supabase-server';
import AdminClient from './AdminClient';

export default async function AdminPage() {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (!['manager', 'owner'].includes(profile?.role ?? '')) redirect('/');

  const supabase = createSupabaseServer();
  const today = new Date().toISOString().split('T')[0];
  const firstOfMonth = new Date();
  firstOfMonth.setDate(1);
  const monthStr = firstOfMonth.toISOString().split('T')[0];

  // Rezerwacje (ostatnie 60 dni + przyszłe)
  const since = new Date();
  since.setDate(since.getDate() - 60);
  const { data: bookings } = await supabase
    .from('bookings')
    .select(`
      id, service_type, scheduled_date, scheduled_time, duration_hours,
      total_price, cleaner_price, status, created_at, address_snapshot,
      client:profiles!bookings_client_id_fkey(id, full_name, phone),
      cleaner:profiles!bookings_cleaner_id_fkey(id, full_name)
    `)
    .gte('scheduled_date', since.toISOString().split('T')[0])
    .order('scheduled_date', { ascending: false })
    .limit(200);

  // Sprzątaczki
  const { data: cleaners } = await supabase
    .from('profiles')
    .select('id, full_name, phone, city, is_active, created_at')
    .eq('role', 'cleaner')
    .order('full_name');

  // Statystyki finansowe — ten miesiąc
  const { data: monthBookings } = await supabase
    .from('bookings')
    .select('total_price, cleaner_price, status')
    .gte('scheduled_date', monthStr)
    .in('status', ['completed', 'paid', 'assigned', 'confirmed', 'in_progress']);

  const monthRevenue    = (monthBookings ?? []).reduce((s, b) => s + (b.total_price ?? 0), 0);
  const monthPayout     = (monthBookings ?? []).filter(b => b.status === 'completed').reduce((s, b) => s + (b.cleaner_price ?? 0), 0);
  const monthCommission = (monthBookings ?? []).filter(b => b.status === 'completed').reduce((s, b) => s + ((b.total_price ?? 0) - (b.cleaner_price ?? 0)), 0);

  // Zlecenia dziś
  const todayCount = (bookings ?? []).filter(b => b.scheduled_date === today).length;

  // Supabase returns joins as arrays — flatten to single object
  const flatBookings = (bookings ?? []).map(b => ({
    ...b,
    client: Array.isArray(b.client) ? (b.client[0] ?? null) : b.client,
    cleaner: Array.isArray(b.cleaner) ? (b.cleaner[0] ?? null) : b.cleaner,
  }));

  return (
    <AdminClient
      profile={profile}
      bookings={flatBookings as any}
      cleaners={cleaners ?? []}
      stats={{ monthRevenue, monthPayout, monthCommission, todayCount }}
    />
  );
}
