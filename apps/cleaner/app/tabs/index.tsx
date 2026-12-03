import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { supabase, getBookingsForCleaner } from '@blino/api';
import type { Booking, CleanerProfile, Profile } from '@blino/types';

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  assigned: { label: 'Przypisane', color: '#8b5cf6' },
  confirmed: { label: 'Potwierdzone', color: '#06b6d4' },
  in_progress: { label: 'W trakcie', color: '#10b981' },
  completed: { label: 'Zakończone', color: '#6b7280' },
};

export default function CleanerHomeScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cleanerProfile, setCleanerProfile] = useState<CleanerProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setProfile(prof);
    const { data: cp } = await supabase.from('cleaner_profiles').select('*').eq('user_id', user.id).single();
    setCleanerProfile(cp);
    if (cp) {
      const list = await getBookingsForCleaner(cp.id);
      setBookings(list);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, []);

  const today = new Date().toISOString().split('T')[0];
  const todayJobs = bookings.filter(b => b.scheduled_date === today && ['assigned', 'confirmed', 'in_progress'].includes(b.status));
  const upcoming = bookings.filter(b => b.scheduled_date > today && ['assigned', 'confirmed'].includes(b.status));
  const recent = bookings.filter(b => b.status === 'completed').slice(0, 5);

  const todayEarnings = todayJobs.reduce((s, b) => s + (b.cleaner_payout || 0), 0);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#2563EB" /></View>;

  const firstName = profile?.full_name?.split(' ')[0] || '';

  return (
    <FlatList
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={
        <>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.greeting}>Cześć, {firstName} 👋</Text>
              <Text style={styles.sub}>Gotowa na dzisiejsze zlecenia?</Text>
            </View>
            <Text style={styles.logo}>blino</Text>
          </View>

          {/* Today summary */}
          <View style={styles.summary}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>{todayJobs.length}</Text>
              <Text style={styles.summaryLabel}>Zlecenia dziś</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryValue, { color: '#10b981' }]}>{todayEarnings.toFixed(0)} zł</Text>
              <Text style={styles.summaryLabel}>Zarobki dziś</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>⭐ {cleanerProfile?.rating?.toFixed(1) || '—'}</Text>
              <Text style={styles.summaryLabel}>Ocena</Text>
            </View>
          </View>

          {/* Not verified warning */}
          {cleanerProfile && !cleanerProfile.is_verified && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>⏳ Twoje konto czeka na weryfikację przez zespół Blino. Zlecenia pojawią się po zatwierdzeniu.</Text>
            </View>
          )}

          {todayJobs.length > 0 && <Text style={styles.sectionTitle}>Dziś</Text>}
        </>
      }
      data={[...todayJobs, ...(upcoming.length > 0 ? [{ _separator: 'upcoming' } as any] : []), ...upcoming, ...(recent.length > 0 ? [{ _separator: 'recent' } as any] : []), ...recent]}
      keyExtractor={(item, i) => item._separator ? item._separator + i : item.id}
      contentContainerStyle={{ paddingBottom: 32 }}
      renderItem={({ item }) => {
        if (item._separator) {
          return <Text style={styles.sectionTitle}>{item._separator === 'upcoming' ? 'Nadchodzące' : 'Ostatnie zakończone'}</Text>;
        }
        return <JobCard booking={item} />;
      }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🧹</Text>
          <Text style={styles.emptyTitle}>Brak zleceń</Text>
          <Text style={styles.emptySub}>Zlecenia pojawią się tu po weryfikacji konta</Text>
        </View>
      }
    />
  );
}

function JobCard({ booking }: { booking: Booking }) {
  const status = STATUS_LABELS[booking.status] || { label: booking.status, color: '#6b7280' };
  const date = new Date(booking.scheduled_date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
  return (
    <TouchableOpacity style={styles.card} onPress={() => router.push(`/job/${booking.id}`)}>
      <View style={[styles.cardBar, { backgroundColor: status.color }]} />
      <View style={styles.cardContent}>
        <Text style={styles.cardDate}>{date} · {booking.scheduled_time?.slice(0, 5)}</Text>
        <Text style={styles.cardAddress} numberOfLines={1}>
          {booking.address?.street}, {booking.address?.city}
        </Text>
        <Text style={styles.cardHours}>{booking.estimated_hours}h · {booking.service_type}</Text>
      </View>
      <Text style={styles.cardPayout}>{booking.cleaner_payout?.toFixed(0)} zł</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    padding: 24, paddingTop: 56, backgroundColor: '#fff',
  },
  greeting: { fontSize: 20, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  logo: { fontSize: 22, fontWeight: '800', color: '#2563EB' },
  summary: {
    flexDirection: 'row', backgroundColor: '#fff',
    paddingVertical: 16, marginTop: 1, borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: 20, fontWeight: '700', color: '#111827' },
  summaryLabel: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: '#f3f4f6' },
  warningBox: { backgroundColor: '#fffbeb', margin: 16, borderRadius: 10, padding: 12 },
  warningText: { fontSize: 13, color: '#92400e', lineHeight: 18 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#6b7280', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { flexDirection: 'row', backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 10, borderRadius: 12, overflow: 'hidden', alignItems: 'center' },
  cardBar: { width: 4, alignSelf: 'stretch' },
  cardContent: { flex: 1, padding: 14 },
  cardDate: { fontSize: 13, fontWeight: '700', color: '#111827' },
  cardAddress: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  cardHours: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  cardPayout: { fontSize: 16, fontWeight: '700', color: '#10b981', paddingRight: 14 },
  empty: { alignItems: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#374151' },
  emptySub: { fontSize: 13, color: '#9ca3af', marginTop: 4, textAlign: 'center', paddingHorizontal: 32 },
});
