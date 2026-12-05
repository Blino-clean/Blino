// @ts-nocheck
import { cookies } from 'next/headers';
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

  try {
    const { data } = await supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(50);
    bookings = data || [];
  } catch {}

  try {
    const { data } = await supabase.from('profiles').select('*').eq('role', 'cleaner');
    cleaners = data || [];
  } catch {}

  return <AdminClient bookings={bookings} cleaners={cleaners} />;
}
