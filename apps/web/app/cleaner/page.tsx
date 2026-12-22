export const dynamic = 'force-dynamic';
import { redirect } from 'next/navigation';
import { createSupabaseServer } from '../../lib/supabase-server';
import CleanerClient from './CleanerClient';

export default async function CleanerPage() {
  const supabase = createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles')
    .select('id, full_name, role, phone, avatar_url, districts').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'cleaner') redirect('/');

  const [cp, bk, details, events, reports, reviews] = await Promise.all([
    supabase.from('cleaner_profiles').select('is_verified').eq('user_id', user.id).maybeSingle(),
    supabase.from('bookings').select('*').eq('cleaner_id', user.id).order('scheduled_date').order('scheduled_time').limit(500),
    supabase.rpc('my_job_details'), // imię i telefon klienta, kod do domofonu: tylko dla trwających zleceń
    supabase.from('cleaner_calendar_events').select('*').eq('cleaner_id', user.id).order('date'),
    supabase.from('cleaner_reports').select('*').eq('cleaner_id', user.id).order('created_at', { ascending: false }).limit(20),
    supabase.from('reviews')
      .select('id, score, comment, reply, created_at, booking:bookings!reviews_booking_id_fkey(service_type, scheduled_date)')
      .eq('cleaner_id', user.id).order('created_at', { ascending: false }).limit(100),
  ]);
  for (const [name, r] of Object.entries({ bookings: bk, details, events, reports, reviews })) {
    if (r.error) console.error(`[cleaner] ${name}:`, r.error.message);
  }

  const info = new Map((details.data ?? []).map((d: any) => [d.booking_id, d]));
  const bookings = (bk.data ?? []).map((b: any) => ({ ...b, details: info.get(b.id) ?? null }));

  return (
    <CleanerClient
      profile={profile}
      verified={!!cp.data?.is_verified}
      bookings={bookings}
      calendarEvents={events.data ?? []}
      reports={reports.data ?? []}
      reviews={(reviews.data ?? []) as any}
    />
  );
}
