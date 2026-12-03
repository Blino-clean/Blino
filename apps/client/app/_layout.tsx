import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { supabase } from '@blino/api/client';
import { usePushNotifications } from '@blino/api/hooks/usePushNotifications';
import type { Session } from '@supabase/supabase-js';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const inAuth = segments[0] === 'auth';
    if (!session && !inAuth) router.replace('/auth/login');
    else if (session && inAuth) router.replace('/(tabs)');
  }, [session, segments]);

  // Rejestracja push tokenów po zalogowaniu
  usePushNotifications(session?.user?.id ?? null);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="auth" />
      <Stack.Screen name="booking/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="addresses/index" />
    </Stack>
  );
}
