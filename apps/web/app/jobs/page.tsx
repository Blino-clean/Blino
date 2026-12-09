import { redirect } from 'next/navigation';
import { createSupabaseServer, getUser } from '../../lib/supabase-server';
import JobsClient from './JobsClient';

export default async function JobsPage() {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (profile?.role !== 'cleaner') redirect('/');

  const supabase = createSupabaseServer();
  // Dzisiejsza data wg czasu Warszawy (UTC pokazywałoby wczorajsze zlecenia między 00:00 a 02:00)
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });

  // Dzisiejsze zlecenia
  const { data: todayJobs } = await supabase
    .from('bookings')
    .select(`
      id, service_type, scheduled_date, scheduled_time, duration_hours,
      total_price, cleaner_price, status, address_snapshot,
      client:profiles!bookings_client_id_fkey(full_name, phone)
    `)
    .eq('cleaner_id', user.id)
    .eq('scheduled_date', today)
    .order('scheduled_time');

  // Nadchodzące (bez dzisiaj)
  const { data: upcomingJobs } = await supabase
    .from('bookings')
    .select(`
      id, service_type, scheduled_date, scheduled_time, duration_hours,
      total_price, cleaner_price, status, address_snapshot,
      client:profiles!bookings_client_id_fkey(full_name, phone)
    `)
    .eq('cleaner_id', user.id)
    .gt('scheduled_date', today)
    .in('status', ['assigned', 'confirmed'])
    .order('scheduled_date')
    .limit(10);

  // Historia (ostatnie 30 dni)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const { data: historyJobs } = await supabase
    .from('bookings')
    .select('id, service_type, scheduled_date, duration_hours, cleaner_price, status')
    .eq('cleaner_id', user.id)
    .eq('status', 'completed')
    .gte('scheduled_date', thirtyDaysAgo.toISOString().split('T')[0])
    .order('scheduled_date', { ascending: false })
    .limit(20);

  // Zarobki tego miesiąca
  const firstOfMonth = new Date();
  firstOfMonth.setDate(1);
  const { data: monthEarnings } = await supabase
    .from('bookings')
    .select('cleaner_price')
    .eq('cleaner_id', user.id)
    .eq('status', 'completed')
    .gte('scheduled_date', firstOfMonth.toISOString().split('T')[0]);

  const earnedThisMonth = (monthEarnings ?? []).reduce((s, b) => s + (b.cleaner_price ?? 0), 0);

  // Recenzje
  const { data: reviews } = await supabase
    .from('reviews')
    .select(`
      id, score, comment, reply, created_at,
      client:profiles!reviews_client_id_fkey(full_name),
      booking:bookings!reviews_booking_id_fkey(service_type, scheduled_date)
    `)
    .eq('cleaner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  // Poziom sprzątaczki: wszystkie zakończone zlecenia + średnia z ostatnich opinii
  const { count: completedTotal } = await supabase
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('cleaner_id', user.id)
    .eq('status', 'completed');
  const scores = (reviews ?? []).map((r: any) => Number(r.score)).filter(n => !Number.isNaN(n));
  const avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

  return (
    <JobsClient
      profile={profile}
      cleanerId={user.id}
      todayJobs={(todayJobs ?? []) as any}
      upcomingJobs={(upcomingJobs ?? []) as any}
      historyJobs={(historyJobs ?? []) as any}
      earnedThisMonth={earnedThisMonth}
      reviews={reviews ?? []}
      completedTotal={completedTotal ?? 0}
      avgScore={avgScore}
    />
  );
}
