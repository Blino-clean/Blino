import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Switch, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase, getBookingById, getChecklistTemplate, saveChecklist, submitSurvey, updateBookingStatus } from '@blino/api';
import type { Booking, ChecklistItem, CleanerProfile } from '@blino/types';

type Phase = 'details' | 'checklist' | 'survey' | 'done';

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [cleanerProfile, setCleanerProfile] = useState<CleanerProfile | null>(null);
  const [phase, setPhase] = useState<Phase>('details');
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Survey state
  const [condition, setCondition] = useState(3);
  const [duration, setDuration] = useState('');
  const [clientPresent, setClientPresent] = useState(false);
  const [issues, setIssues] = useState('');
  const [extraWork, setExtraWork] = useState('');
  const [surveyNotes, setSurveyNotes] = useState('');

  useEffect(() => {
    async function load() {
      const b = await getBookingById(id);
      setBooking(b);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: cp } = await supabase.from('cleaner_profiles').select('*').eq('user_id', user.id).single();
        setCleanerProfile(cp);
      }
      const tmpl = await getChecklistTemplate(b.service_type);
      if (tmpl) setItems(tmpl.items.map(i => ({ ...i, done: false })));
      setLoading(false);
    }
    load();
  }, [id]);

  function toggleItem(itemId: string) {
    setItems(prev => prev.map(i => i.id === itemId ? { ...i, done: !i.done } : i));
  }

  async function handleStartJob() {
    if (!booking) return;
    await updateBookingStatus(booking.id, 'in_progress');
    setBooking(prev => prev ? { ...prev, status: 'in_progress' } : prev);
    setPhase('checklist');
  }

  async function handleChecklistDone() {
    const missing = items.filter(i => i.required && !i.done);
    if (missing.length > 0) {
      Alert.alert('Uzupełnij listę', `Wymagane zadania: ${missing.map(i => i.label).join(', ')}`);
      return;
    }
    setSubmitting(true);
    try {
      await saveChecklist(booking!.id, cleanerProfile!.id, items);
      setPhase('survey');
    } catch (e: any) {
      Alert.alert('Błąd', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSurveySubmit() {
    if (!duration || parseInt(duration) <= 0) {
      Alert.alert('Uzupełnij czas', 'Podaj rzeczywisty czas sprzątania w minutach.');
      return;
    }
    setSubmitting(true);
    try {
      await submitSurvey({
        bookingId: booking!.id,
        cleanerProfileId: cleanerProfile!.id,
        conditionOnArrival: condition,
        durationActual: parseInt(duration) / 60,
        clientPresent,
        issuesFound: issues || undefined,
        extraWorkDone: extraWork || undefined,
        notes: surveyNotes || undefined,
      });
      setPhase('done');
    } catch (e: any) {
      Alert.alert('Błąd', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#2563EB" /></View>;
  if (!booking) return <View style={styles.center}><Text>Nie znaleziono zlecenia</Text></View>;

  // PHASE: DETAILS
  if (phase === 'details') {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>← Wróć</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Szczegóły zlecenia</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{booking.service_type}</Text>
          <Text style={styles.cardDate}>
            {new Date(booking.scheduled_date).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })} · {booking.scheduled_time?.slice(0, 5)}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Adres</Text>
          <Text style={styles.addressText}>{booking.address?.street}</Text>
          <Text style={styles.addressText}>{booking.address?.postal_code} {booking.address?.city}</Text>
          {booking.address?.floor && <Text style={styles.addressNote}>Piętro: {booking.address.floor}</Text>}
          {booking.address?.access_notes && <Text style={styles.addressNote}>Dostęp: {booking.address.access_notes}</Text>}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Zlecenie</Text>
          <Text style={styles.detailRow}>⏱ Szacowany czas: <Text style={styles.detailVal}>{booking.estimated_hours}h</Text></Text>
          <Text style={styles.detailRow}>💰 Twój zarobek: <Text style={[styles.detailVal, { color: '#10b981' }]}>{booking.cleaner_payout?.toFixed(2)} zł</Text></Text>
          {booking.notes && <Text style={styles.detailRow}>📝 Uwagi klienta: <Text style={styles.detailVal}>{booking.notes}</Text></Text>}
        </View>

        {['assigned', 'confirmed'].includes(booking.status) && (
          <TouchableOpacity style={styles.startBtn} onPress={handleStartJob}>
            <Text style={styles.startBtnText}>🚀 Rozpocznij sprzątanie</Text>
          </TouchableOpacity>
        )}

        {booking.status === 'in_progress' && (
          <TouchableOpacity style={styles.startBtn} onPress={() => setPhase('checklist')}>
            <Text style={styles.startBtnText}>📋 Przejdź do checklisty</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    );
  }

  // PHASE: CHECKLIST
  if (phase === 'checklist') {
    const done = items.filter(i => i.done).length;
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Checklista</Text>
          <Text style={styles.headerSub}>{done}/{items.length} zadań</Text>
        </View>

        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(done / items.length) * 100}%` }]} />
        </View>

        {items.map(item => (
          <TouchableOpacity key={item.id} style={styles.checkItem} onPress={() => toggleItem(item.id)}>
            <View style={[styles.checkbox, item.done && styles.checkboxDone]}>
              {item.done && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <View style={styles.checkLabel}>
              <Text style={[styles.checkText, item.done && styles.checkTextDone]}>{item.label}</Text>
              {item.required && !item.done && <Text style={styles.required}>Wymagane</Text>}
            </View>
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          style={[styles.startBtn, submitting && styles.startBtnDisabled]}
          onPress={handleChecklistDone}
          disabled={submitting}
        >
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.startBtnText}>Gotowe → Ankieta</Text>}
        </TouchableOpacity>
        <View style={{ height: 32 }} />
      </ScrollView>
    );
  }

  // PHASE: SURVEY
  if (phase === 'survey') {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Ankieta po zleceniu</Text>
          <Text style={styles.headerSub}>Wypełnij przed zakończeniem</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Stan mieszkania przy przyjeździe</Text>
          <View style={styles.ratingRow}>
            {[1, 2, 3, 4, 5].map(n => (
              <TouchableOpacity key={n} style={[styles.ratingBtn, condition === n && styles.ratingBtnActive]} onPress={() => setCondition(n)}>
                <Text style={[styles.ratingNum, condition === n && styles.ratingNumActive]}>{n}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.ratingHint}>1 = bardzo brudne · 5 = prawie czyste</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Rzeczywisty czas sprzątania (minuty)</Text>
          <TextInput
            style={styles.input}
            value={duration}
            onChangeText={setDuration}
            keyboardType="number-pad"
            placeholder="np. 120"
            placeholderTextColor="#aaa"
          />
        </View>

        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.sectionTitle}>Klient był obecny</Text>
            <Switch value={clientPresent} onValueChange={setClientPresent} trackColor={{ true: '#2563EB' }} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Problemy (opcjonalnie)</Text>
          <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} value={issues} onChangeText={setIssues} multiline placeholder="Opisz ewentualne problemy..." placeholderTextColor="#aaa" />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Dodatkowa praca (opcjonalnie)</Text>
          <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} value={extraWork} onChangeText={setExtraWork} multiline placeholder="Co zostało wykonane ponad standard?" placeholderTextColor="#aaa" />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Uwagi (opcjonalnie)</Text>
          <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} value={surveyNotes} onChangeText={setSurveyNotes} multiline placeholder="Dowolne uwagi..." placeholderTextColor="#aaa" />
        </View>

        <TouchableOpacity
          style={[styles.startBtn, submitting && styles.startBtnDisabled]}
          onPress={handleSurveySubmit}
          disabled={submitting}
        >
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.startBtnText}>✅ Zakończ zlecenie</Text>}
        </TouchableOpacity>
        <View style={{ height: 32 }} />
      </ScrollView>
    );
  }

  // PHASE: DONE
  return (
    <View style={styles.doneContainer}>
      <Text style={styles.doneIcon}>🎉</Text>
      <Text style={styles.doneTitle}>Zlecenie zakończone!</Text>
      <Text style={styles.doneSub}>Świetna robota!</Text>
      <View style={styles.doneEarning}>
        <Text style={styles.doneEarningLabel}>Twój zarobek</Text>
        <Text style={styles.doneEarningVal}>{booking.cleaner_payout?.toFixed(2)} zł</Text>
      </View>
      <TouchableOpacity style={styles.startBtn} onPress={() => router.replace('/(tabs)')}>
        <Text style={styles.startBtnText}>Wróć do zleceń</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { backgroundColor: '#fff', padding: 20, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  back: { marginBottom: 8 },
  backText: { color: '#2563EB', fontSize: 14, fontWeight: '600' },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#111827' },
  headerSub: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  card: { backgroundColor: '#2563EB', margin: 16, borderRadius: 14, padding: 20 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#fff', textTransform: 'capitalize' },
  cardDate: { fontSize: 13, color: '#bfdbfe', marginTop: 4 },
  section: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 12, borderRadius: 12, padding: 16 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  addressText: { fontSize: 15, color: '#111827', fontWeight: '500' },
  addressNote: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  detailRow: { fontSize: 14, color: '#374151', marginBottom: 6 },
  detailVal: { fontWeight: '600', color: '#111827' },
  startBtn: { backgroundColor: '#2563EB', borderRadius: 12, margin: 16, paddingVertical: 16, alignItems: 'center' },
  startBtnDisabled: { opacity: 0.6 },
  startBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  progressBar: { height: 4, backgroundColor: '#e5e7eb', marginHorizontal: 16, marginTop: 8, borderRadius: 2 },
  progressFill: { height: 4, backgroundColor: '#2563EB', borderRadius: 2 },
  checkItem: { flexDirection: 'row', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 8, borderRadius: 10, padding: 14, alignItems: 'center' },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#d1d5db', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  checkboxDone: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  checkmark: { color: '#fff', fontSize: 14, fontWeight: '700' },
  checkLabel: { flex: 1 },
  checkText: { fontSize: 14, color: '#111827' },
  checkTextDone: { textDecorationLine: 'line-through', color: '#9ca3af' },
  required: { fontSize: 11, color: '#ef4444', marginTop: 2 },
  ratingRow: { flexDirection: 'row', gap: 10 },
  ratingBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: '#e5e7eb', justifyContent: 'center', alignItems: 'center' },
  ratingBtnActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  ratingNum: { fontSize: 16, fontWeight: '700', color: '#374151' },
  ratingNumActive: { color: '#fff' },
  ratingHint: { fontSize: 11, color: '#9ca3af', marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  input: { borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#111827', backgroundColor: '#f9fafb' },
  doneContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, backgroundColor: '#fff' },
  doneIcon: { fontSize: 72, marginBottom: 16 },
  doneTitle: { fontSize: 28, fontWeight: '800', color: '#111827', marginBottom: 8 },
  doneSub: { fontSize: 16, color: '#6b7280', marginBottom: 32 },
  doneEarning: { backgroundColor: '#f0fdf4', borderRadius: 16, paddingHorizontal: 32, paddingVertical: 20, alignItems: 'center', marginBottom: 32 },
  doneEarningLabel: { fontSize: 13, color: '#6b7280', marginBottom: 4 },
  doneEarningVal: { fontSize: 36, fontWeight: '800', color: '#10b981' },
});
