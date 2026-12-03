'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PackagesClient from './PackagesClient';

export default async function PackagesPage() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Pobierz definicje pakietów
  const { data: packages } = await supabase
    .from('package_definitions')
    .select('*')
    .eq('is_active', true)
    .order('sort_order');

  // Pobierz aktywne pakiety klienta
  const { data: myPackages } = await supabase
    .from('v_client_package_summary')
    .select('*')
    .eq('client_id', user.id)
    .order('purchased_at', { ascending: false });

  return (
    <PackagesClient
      userId={user.id}
      packageDefs={packages ?? []}
      myPackages={myPackages ?? []}
    />
  );
}
