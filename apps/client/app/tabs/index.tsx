import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert,
} from 'react-native';
import { router } from 'expo-router';
import { supabase, getBookingsForClient } from '@blino/api';
import type { Booking, Profile } from '@blino/types';

const SERVICE_LABELS: Record<string, string> = {
  standard: 'Sprzątanie standardowe',
  deep: 'Sprzątanie gruntowne',
  airbnb: 'Sprzątanie Airbnb',
  move_in_out: 'Zdanie/Przejęcie lokalu',
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending_payment: { label: 'Oczekuje na płatność', color: '#f59e0b' },
  paid: { label: 'Opłacone', color: '#3b82f6' },
  assigned: { label: 'Sprzątaczka przypisana', color: '#8b5cf6' },
  confirmed: { label: 'Potwierdzone', color: '#06b6d4' },
  in_progress: { label: 'W trakcie', color: '#10b981' },
  completed: { label: 'Zakończone', color: '#6b7280' },
  cancelled: { label: 'Anulowane', color: '#ef4444' },
};

export default function HomeScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setProfile(prof);
    const list = await getBookingsForClient(user.id);
    setBookings(list);
  }

  useEffect(() => { load(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, []);

  const upcoming = bookings.filter(b => ['paid', 'assigned', 'confirmed', 'in_progress'].includes(b.status));
  const past = bookings.filter(b => ['completed', 'cancelled'].includes(b.status)).slice(0, 5);

  const firstName = profile?.full_name?.split(' ')[0] || 'tam';

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Cześć, {firstName} 👋</Text>
          <Text style={styles.sub}>Zarezerwuj sprzątanie w kilka sekund</Text>
        </View>
        <Text style={styles.logo}>blino</Text>
      </View>

      {/* CTA */}
      <TouchableOpacity style={styles.cta} onPress={() => router.push('/booking/new')}>
        <Text style={styles.ctaIcon}>✨</Text>
        <View style={styles.ctaText}>
          <Text style={styles.ctaTitle}>Zamów sprzątanie</Text>
          <Text style={styles.ctaSub}>od 85 zł/h · szybka realizacja</Text>
        </View>
        <Text style={styles.ctaArrow}>→</Text>
      </TouchableOpacity>

      {/* Upcoming bookings */}
      {upcoming.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Nadchodzące</Text>
          {upcoming.map(b => <BookingCard key={b.id} booking={b} />)}
        </View>
      )}

      {/* Empty state */}
      {upcoming.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🧹</Text>
          <Text style={styles.emptyTitle}>Brak aktywnych rezerwacji</Text>
          <Text style={styles.emptySub}>Zarezerwuj pierwsze sprzątanie już teraz!</Text>
        </View>
      )}

      {/* Services */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Nasze usługi</Text>
        <View style={styles.services}>
          {Object.entries(SERVICE_LABELS).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={styles.serviceCard}
              onPress={() => router.push({ pathname: '/booking/new', params: { service: key } })}
            >
              <Text style={styles.serviceIcon}>{serviceIcon(key)}</Text>
              <Text style={styles.serviceLabel}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Past bookings */}
      {past.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Historia</Text>
          {past.map(b => <BookingCard key={b.id} booking={b} />)}
          <TouchableOpacity onPress={() => router.push('/bookings')}>
            <Text style={styles.seeAll}>Zobacz wszystkie →</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function serviceIcon(type: string) {
  const icons: Record<string, string> = { standard: '🧹', deep: '🫧', airbnb: '🏠', move_in_out: '📦' };
  return icons[type] || '✨';
}

function BookingCard({ booking }: { booking: Booking }) {
  const status = STATUS_LABELS[booking.status] || { label: booking.status, color: '#6b7280' };
  const date = new Date(booking.scheduled_date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
  return (
    <TouchableOpacity style={styles.card} onPress={() => router.push(`/booking/${booking.id}`)}>
      <View style={[styles.cardBar, { backgroundColor: status.color }]} />
      <View style={styles.cardContent}>
        <Text style={styles.cardService}>{SERVICE_LABELS[booking.service_type] || booking.service_type}</Text>
        <Text style={styles.cardDate}>{date} · {booking.scheduled_time?.slice(0, 5)}</Text>
        <View style={[styles.badge, { backgroundColor: status.color + '20' }]}>
          <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
      <Text style={styles.cardPrice}>{booking.total_price} zł</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 24, paddingTop: 56, backgroundColor: '#fff' },
  greeting: { fontSize: 22, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  logo: { fontSize: 24, fontWeight: '800', color: '#2563EB', letterSpacing: -1 },
  cta: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#2563EB',
    margin: 16, borderRadius: 16, padding: 20,
  },
  ctaIcon: { fontSize: 28, marginRight: 12 },
  ctaText: { flex: 1 },
  ctaTitle: { fontSize: 16, fontWeight: '700', color: '#fff' },
  ctaSub: { fontSize: 12, color: '#bfdbfe', marginTop: 2 },
  ctaArrow: { fontSize: 20, color: '#fff' },
  section: { paddingHorizontal: 16, marginBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 12, marginTop: 8 },
  card: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12,
    marginBottom: 10, overflow: 'hidden', alignItems: 'center',
  },
  cardBar: { width: 4, alignSelf: 'stretch' },
  cardContent: { flex: 1, padding: 14 },
  cardService: { fontSize: 14, fontWeight: '600', color: '#111827' },
  cardDate: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  badge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  cardPrice: { fontSize: 15, fontWeight: '700', color: '#111827', paddingRight: 14 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#374151' },
  emptySub: { fontSize: 13, color: '#9ca3af', marginTop: 4 },
  services: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  serviceCard: {
    width: '47%', backgroundColor: '#fff', borderRadius: 12,
    padding: 16, alignItems: 'center',
  },
  serviceIcon: { fontSize: 32, marginBottom: 8 },
  serviceLabel: { fontSize: 12, fontWeight: '600', color: '#374151', textAlign: 'center' },
  seeAll: { color: '#2563EB', fontWeight: '600', fontSize: 13, textAlign: 'center', marginTop: 8 },
});
