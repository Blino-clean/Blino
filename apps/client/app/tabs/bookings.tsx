import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { supabase, getBookingsForClient } from '@blino/api';
import type { Booking } from '@blino/types';

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending_payment: { label: 'Oczekuje na płatność', color: '#f59e0b' },
  paid: { label: 'Opłacone', color: '#3b82f6' },
  assigned: { label: 'Sprzątaczka przypisana', color: '#8b5cf6' },
  confirmed: { label: 'Potwierdzone', color: '#06b6d4' },
  in_progress: { label: 'W trakcie', color: '#10b981' },
  completed: { label: 'Zakończone', color: '#6b7280' },
  cancelled: { label: 'Anulowane', color: '#ef4444' },
  refunded: { label: 'Zwrócone', color: '#6b7280' },
};

const SERVICE_LABELS: Record<string, string> = {
  standard: 'Standardowe', deep: 'Gruntowne', airbnb: 'Airbnb', move_in_out: 'Zdanie lokalu',
};

export default function BookingsScreen() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const list = await getBookingsForClient(user.id);
    setBookings(list);
  }

  useEffect(() => { load(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, []);

  const filtered = bookings.filter(b => {
    if (filter === 'active') return ['pending_payment', 'paid', 'assigned', 'confirmed', 'in_progress'].includes(b.status);
    if (filter === 'completed') return ['completed', 'cancelled', 'refunded'].includes(b.status);
    return true;
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Moje rezerwacje</Text>
      </View>

      {/* Filter tabs */}
      <View style={styles.filters}>
        {(['all', 'active', 'completed'] as const).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.filterBtn, filter === f && styles.filterActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {f === 'all' ? 'Wszystkie' : f === 'active' ? 'Aktywne' : 'Zakończone'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={b => b.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyText}>Brak rezerwacji</Text>
          </View>
        }
        renderItem={({ item: b }) => {
          const status = STATUS_LABELS[b.status] || { label: b.status, color: '#6b7280' };
          const date = new Date(b.scheduled_date).toLocaleDateString('pl-PL', {
            day: 'numeric', month: 'long', year: 'numeric',
          });
          return (
            <TouchableOpacity style={styles.card} onPress={() => router.push(`/booking/${b.id}`)}>
              <View style={styles.cardTop}>
                <Text style={styles.service}>{SERVICE_LABELS[b.service_type] || b.service_type}</Text>
                <Text style={styles.price}>{b.total_price} zł</Text>
              </View>
              <Text style={styles.date}>{date} · {b.scheduled_time?.slice(0, 5)}</Text>
              <Text style={styles.address} numberOfLines={1}>
                {b.address?.street}, {b.address?.city}
              </Text>
              <View style={[styles.badge, { backgroundColor: status.color + '20' }]}>
                <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={() => router.push('/booking/new')}>
        <Text style={styles.fabText}>+ Nowa rezerwacja</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  header: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: '700', color: '#111827' },
  filters: { flexDirection: 'row', backgroundColor: '#fff', paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  filterActive: { backgroundColor: '#2563EB' },
  filterText: { fontSize: 13, fontWeight: '600', color: '#6b7280' },
  filterTextActive: { color: '#fff' },
  list: { padding: 16, paddingBottom: 100 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  service: { fontSize: 15, fontWeight: '700', color: '#111827' },
  price: { fontSize: 15, fontWeight: '700', color: '#2563EB' },
  date: { fontSize: 13, color: '#6b7280', marginBottom: 2 },
  address: { fontSize: 12, color: '#9ca3af', marginBottom: 8 },
  badge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  fab: {
    position: 'absolute', bottom: 24, left: 20, right: 20,
    backgroundColor: '#2563EB', borderRadius: 14, paddingVertical: 16, alignItems: 'center',
  },
  fabText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
