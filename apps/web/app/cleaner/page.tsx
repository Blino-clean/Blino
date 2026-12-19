import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { redirect } from 'next/navigation';
import CleanerClient from './CleanerClient';

export default async function CleanerPage() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );

  let profile = null;
  let verified = false;
  let bookings = [];
  let calendarEvents = [];
  let reports = [];

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, full_name, role, phone, avatar_url')
      .eq('id', user.id)
      .single();

    if (!profileData || profileData.role !== 'cleaner') redirect('/dashboard');
    profile = profileData;
    try {
      const { data: cp } = await supabase.from('cleaner_profiles').select('is_verified').eq('user_id', user.id).maybeSingle();
      verified = !!cp?.is_verified;
    } catch {}
  } catch { redirect('/login'); }

  try {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .eq('cleaner_id', profile.id)
      .order('scheduled_date', { ascending: true })
      .limit(500);
    if (error) console.error('[cleaner] bookings:', error.message);
    // Dane klienta (imię, telefon) — osobno, bo nie każda sprzątaczka ma do nich dostęp
    let clients: Record<string, any> = {};
    const ids = Array.from(new Set((data || []).map((b: any) => b.client_id).filter(Boolean)));
    if (ids.length) {
      const { data: cl } = await supabase.from('profiles').select('id, full_name, phone').in('id', ids);
      for (const c of cl || []) clients[c.id] = c;
    }
    for (const b of data || []) (b as any).client = clients[(b as any).client_id] ?? null;
    bookings = data || [];
  } catch {}

  try {
    const { data } = await supabase
      .from('cleaner_calendar_events')
      .select('*')
      .eq('cleaner_id', profile.id)
      .order('date', { ascending: true });
    calendarEvents = data || [];
  } catch {}

  try {
    const { data } = await supabase
      .from('cleaner_reports')
      .select('*')
      .eq('cleaner_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(20);
    reports = data || [];
  } catch {}

  return (
    <CleanerClient
      profile={profile}
      verified={verified}
      bookings={bookings}
      calendarEvents={calendarEvents}
      reports={reports}
    />
  );
}
