import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { getAddresses, createAddress } from '@blino/api/addresses';
import { createBooking, calculatePrice, HOURLY_RATE } from '@blino/api/bookings';
import { getSession } from '@blino/api/auth';
import type { ClientAddress, ServiceType } from '@blino/types';

// ─── Types ───────────────────────────────────────────────────────────────────
type Step = 'service' | 'address' | 'datetime' | 'hours' | 'summary';

const SERVICES: { type: ServiceType; label: string; desc: string; icon: string; baseHours: number }[] = [
  { type: 'standard', label: 'Standardowe', desc: 'Odkurzanie, mycie podłóg, łazienka, kuchnia', icon: '🧹', baseHours: 2 },
  { type: 'deep', label: 'Gruntowne', desc: 'Wszystko + okna, lodówka, piekarnik, szafki', icon: '✨', baseHours: 4 },
  { type: 'airbnb', label: 'Airbnb', desc: 'Zmiana pościeli, foto, dezynfekcja, przygotowanie dla gościa', icon: '🏠', baseHours: 3 },
  { type: 'move_in_out', label: 'Zdanie lokalu', desc: 'Gruntowne + dokumentacja fotograficzna', icon: '🔑', baseHours: 5 },
];

const DAYS = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
const MONTHS = ['Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze', 'Lip', 'Sie', 'Wrz', 'Paź', 'Lis', 'Gru'];

const TIME_SLOTS = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

// ─── Helpers ─────────────────────────────────────────────────────────────────
function getNext14Days() {
  const days = [];
  const today = new Date();
  for (let i = 1; i <= 14; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push(d);
  }
  return days;
}

function formatDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function NewBookingScreen() {
  const [step, setStep] = useState<Step>('service');
  const [service, setService] = useState<ServiceType | null>(null);
  const [addresses, setAddresses] = useState<ClientAddress[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<ClientAddress | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [hours, setHours] = useState(2);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  // New address form
  const [newLabel, setNewLabel] = useState('Dom');
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newPostal, setNewPostal] = useState('');
  const [newFloor, setNewFloor] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const days = getNext14Days();

  useEffect(() => {
    getSession().then(({ data }) => {
      if (data.session) setUserId(data.session.user.id);
    });
  }, []);

  useEffect(() => {
    if (step === 'address' && userId) loadAddresses();
  }, [step, userId]);

  useEffect(() => {
    if (service) {
      const svc = SERVICES.find(s => s.type === service);
      if (svc) setHours(svc.baseHours);
    }
  }, [service]);

  async function loadAddresses() {
    if (!userId) return;
    const { data } = await getAddresses(userId);
    if (data) {
      setAddresses(data);
      const def = data.find(a => a.is_default) || data[0];
      if (def) setSelectedAddress(def);
    }
  }

  async function handleAddAddress() {
    if (!newStreet || !newCity || !newPostal) {
      Alert.alert('Uzupełnij dane', 'Ulica, miasto i kod pocztowy są wymagane.');
      return;
    }
    setLoading(true);
    const { error } = await createAddress(userId!, {
      label: newLabel,
      street: newStreet,
      city: newCity,
      postal_code: newPostal,
      floor: newFloor,
      access_notes: newNotes,
      is_default: addresses.length === 0,
    });
    setLoading(false);
    if (error) { Alert.alert('Błąd', error.message); return; }
    setShowAddForm(false);
    setNewStreet(''); setNewCity(''); setNewPostal(''); setNewFloor(''); setNewNotes('');
    loadAddresses();
  }

  async function handleSubmit() {
    if (!service || !selectedAddress || !date || !time || !userId) return;
    setLoading(true);
    const pricing = calculatePrice(hours);
    const { error } = await createBooking({
      client_id: userId,
      address_id: selectedAddress.id,
      service_type: service,
      scheduled_date: formatDate(date),
      scheduled_time: time,
      estimated_hours: hours,
      ...pricing,
    });
    setLoading(false);
    if (error) { Alert.alert('Błąd', error.message); return; }
    Alert.alert(
      'Zlecenie przyjęte! 🎉',
      'Twoje zlecenie zostało zapisane. Nasz team przypisze sprzątaczkę i potwierdzi termin.',
      [{ text: 'OK', onPress: () => router.replace('/(tabs)') }]
    );
  }

  const pricing = calculatePrice(hours);
  const selectedService = SERVICES.find(s => s.type === service);

  // ─── Step: Service ─────────────────────────────────────────────────────────
  if (step === 'service') return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backTxt}>✕</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Nowe zlecenie</Text>
        <View style={{ width: 36 }} />
      </View>
      <View style={s.progress}><View style={[s.progressFill, { width: '25%' }]} /></View>

      <ScrollView style={s.body} showsVerticalScrollIndicator={false}>
        <Text style={s.stepLabel}>Krok 1 z 4</Text>
        <Text style={s.stepTitle}>Rodzaj sprzątania</Text>

        {SERVICES.map(svc => (
          <TouchableOpacity
            key={svc.type}
            style={[s.card, service === svc.type && s.cardSelected]}
            onPress={() => setService(svc.type)}
          >
            <Text style={s.cardIcon}>{svc.icon}</Text>
            <View style={s.cardBody}>
              <Text style={[s.cardLabel, service === svc.type && s.cardLabelSel]}>{svc.label}</Text>
              <Text style={s.cardDesc}>{svc.desc}</Text>
              <Text style={s.cardTime}>od {svc.baseHours}h · {svc.baseHours * HOURLY_RATE} zł</Text>
            </View>
            {service === svc.type && <Text style={s.checkMark}>✓</Text>}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={s.footer}>
        <TouchableOpacity
          style={[s.btn, !service && s.btnDisabled]}
          disabled={!service}
          onPress={() => setStep('address')}
        >
          <Text style={s.btnTxt}>Dalej →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ─── Step: Address ─────────────────────────────────────────────────────────
  if (step === 'address') return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => setStep('service')} style={s.backBtn}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Nowe zlecenie</Text>
        <View style={{ width: 36 }} />
      </View>
      <View style={s.progress}><View style={[s.progressFill, { width: '50%' }]} /></View>

      <ScrollView style={s.body} showsVerticalScrollIndicator={false}>
        <Text style={s.stepLabel}>Krok 2 z 4</Text>
        <Text style={s.stepTitle}>Adres sprzątania</Text>

        {addresses.map(addr => (
          <TouchableOpacity
            key={addr.id}
            style={[s.addrCard, selectedAddress?.id === addr.id && s.addrCardSel]}
            onPress={() => setSelectedAddress(addr)}
          >
            <View style={s.addrRow}>
              <Text style={s.addrLabel}>{addr.label}</Text>
              {addr.is_default && <View style={s.defaultBadge}><Text style={s.defaultBadgeTxt}>domyślny</Text></View>}
            </View>
            <Text style={s.addrStreet}>{addr.street}</Text>
            <Text style={s.addrCity}>{addr.postal_code} {addr.city}</Text>
            {addr.floor ? <Text style={s.addrExtra}>Piętro / lokal: {addr.floor}</Text> : null}
            {addr.access_notes ? <Text style={s.addrExtra}>📝 {addr.access_notes}</Text> : null}
            {selectedAddress?.id === addr.id && <Text style={[s.checkMark, { position: 'absolute', top: 12, right: 12 }]}>✓</Text>}
          </TouchableOpacity>
        ))}

        {!showAddForm ? (
          <TouchableOpacity style={s.addBtn} onPress={() => setShowAddForm(true)}>
            <Text style={s.addBtnTxt}>+ Dodaj nowy adres</Text>
          </TouchableOpacity>
        ) : (
          <View style={s.addForm}>
            <Text style={s.addFormTitle}>Nowy adres</Text>
            <TextInput style={s.input} placeholder="Nazwa (np. Dom, Biuro)" value={newLabel} onChangeText={setNewLabel} />
            <TextInput style={s.input} placeholder="Ulica i numer *" value={newStreet} onChangeText={setNewStreet} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[s.input, { flex: 1 }]} placeholder="Kod pocztowy *" value={newPostal} onChangeText={setNewPostal} keyboardType="numeric" />
              <TextInput style={[s.input, { flex: 2 }]} placeholder="Miasto *" value={newCity} onChangeText={setNewCity} />
            </View>
            <TextInput style={s.input} placeholder="Piętro / numer lokalu" value={newFloor} onChangeText={setNewFloor} />
            <TextInput style={[s.input, { height: 72 }]} placeholder="Uwagi dostępowe (kod, domofon...)" value={newNotes} onChangeText={setNewNotes} multiline />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={[s.btn, { flex: 1, backgroundColor: '#f1f5f9' }]} onPress={() => setShowAddForm(false)}>
                <Text style={[s.btnTxt, { color: '#64748b' }]}>Anuluj</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.btn, { flex: 2 }]} onPress={handleAddAddress} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Zapisz adres</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={s.footer}>
        <TouchableOpacity
          style={[s.btn, (!selectedAddress || showAddForm) && s.btnDisabled]}
          disabled={!selectedAddress || showAddForm}
          onPress={() => setStep('datetime')}
        >
          <Text style={s.btnTxt}>Dalej →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ─── Step: Date & Time ─────────────────────────────────────────────────────
  if (step === 'datetime') return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => setStep('address')} style={s.backBtn}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Nowe zlecenie</Text>
        <View style={{ width: 36 }} />
      </View>
      <View style={s.progress}><View style={[s.progressFill, { width: '75%' }]} /></View>

      <ScrollView style={s.body} showsVerticalScrollIndicator={false}>
        <Text style={s.stepLabel}>Krok 3 z 4</Text>
        <Text style={s.stepTitle}>Data i godzina</Text>

        <Text style={s.sectionLabel}>Wybierz dzień</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.dayScroll}>
          {days.map(d => (
            <TouchableOpacity
              key={d.toISOString()}
              style={[s.dayChip, date && formatDate(date) === formatDate(d) && s.dayChipSel]}
              onPress={() => setDate(d)}
            >
              <Text style={[s.dayName, date && formatDate(date) === formatDate(d) && s.dayNameSel]}>
                {DAYS[d.getDay()]}
              </Text>
              <Text style={[s.dayNum, date && formatDate(date) === formatDate(d) && s.dayNumSel]}>
                {d.getDate()}
              </Text>
              <Text style={[s.dayMon, date && formatDate(date) === formatDate(d) && s.dayMonSel]}>
                {MONTHS[d.getMonth()]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={[s.sectionLabel, { marginTop: 20 }]}>Wybierz godzinę</Text>
        <View style={s.timeGrid}>
          {TIME_SLOTS.map(t => (
            <TouchableOpacity
              key={t}
              style={[s.timeChip, time === t && s.timeChipSel]}
              onPress={() => setTime(t)}
            >
              <Text style={[s.timeTxt, time === t && s.timeTxtSel]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View style={s.footer}>
        <TouchableOpacity
          style={[s.btn, (!date || !time) && s.btnDisabled]}
          disabled={!date || !time}
          onPress={() => setStep('hours')}
        >
          <Text style={s.btnTxt}>Dalej →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ─── Step: Hours + Summary ─────────────────────────────────────────────────
  if (step === 'hours') return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => setStep('datetime')} style={s.backBtn}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Podsumowanie</Text>
        <View style={{ width: 36 }} />
      </View>
      <View style={s.progress}><View style={[s.progressFill, { width: '100%' }]} /></View>

      <ScrollView style={s.body} showsVerticalScrollIndicator={false}>
        <Text style={s.stepLabel}>Krok 4 z 4</Text>
        <Text style={s.stepTitle}>Liczba godzin i podsumowanie</Text>

        {/* Hours picker */}
        <View style={s.hoursPicker}>
          <Text style={s.hoursLabel}>Szacowana liczba godzin</Text>
          <View style={s.hoursRow}>
            <TouchableOpacity style={s.hoursBtn} onPress={() => setHours(h => Math.max(1, h - 0.5))}>
              <Text style={s.hoursBtnTxt}>−</Text>
            </TouchableOpacity>
            <Text style={s.hoursValue}>{hours}h</Text>
            <TouchableOpacity style={s.hoursBtn} onPress={() => setHours(h => Math.min(12, h + 0.5))}>
              <Text style={s.hoursBtnTxt}>+</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.hoursHint}>Możesz zmienić po przyjeździe sprzątaczki</Text>
        </View>

        {/* Summary card */}
        <View style={s.summaryCard}>
          <Text style={s.summaryTitle}>Szczegóły zlecenia</Text>

          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Usługa</Text>
            <Text style={s.summaryVal}>{selectedService?.icon} {selectedService?.label}</Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Adres</Text>
            <Text style={s.summaryVal}>{selectedAddress?.street}, {selectedAddress?.city}</Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Data</Text>
            <Text style={s.summaryVal}>
              {date ? `${DAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}` : '—'}
            </Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Godzina</Text>
            <Text style={s.summaryVal}>{time}</Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Czas</Text>
            <Text style={s.summaryVal}>{hours} godz. × {HOURLY_RATE} zł</Text>
          </View>

          <View style={s.divider} />

          <View style={s.summaryRow}>
            <Text style={[s.summaryKey, { fontWeight: '700', fontSize: 16 }]}>Łączna cena</Text>
            <Text style={s.totalPrice}>{pricing.total_price} zł</Text>
          </View>
          <Text style={s.vatNote}>Cena brutto, płatność po wykonaniu usługi</Text>
        </View>
      </ScrollView>

      <View style={s.footer}>
        <TouchableOpacity style={s.btn} onPress={handleSubmit} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnTxt}>Zamów sprzątanie 🧹</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  );

  return null;
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const BLUE = '#2563EB';

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 56 : 32, paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backTxt: { fontSize: 20, color: '#1e293b' },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#1e293b' },

  progress: { height: 3, backgroundColor: '#e2e8f0' },
  progressFill: { height: 3, backgroundColor: BLUE },

  body: { flex: 1, padding: 20 },
  stepLabel: { fontSize: 12, color: '#94a3b8', fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 4 },
  stepTitle: { fontSize: 22, fontWeight: '700', color: '#1e293b', marginBottom: 24 },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: '#64748b', marginBottom: 10 },

  // Service cards
  card: {
    flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 12,
    borderWidth: 1.5, borderColor: '#e2e8f0', marginBottom: 12, backgroundColor: '#fafafa',
  },
  cardSelected: { borderColor: BLUE, backgroundColor: '#eff6ff' },
  cardIcon: { fontSize: 28, marginRight: 14 },
  cardBody: { flex: 1 },
  cardLabel: { fontSize: 15, fontWeight: '600', color: '#1e293b', marginBottom: 2 },
  cardLabelSel: { color: BLUE },
  cardDesc: { fontSize: 12, color: '#64748b', lineHeight: 16, marginBottom: 4 },
  cardTime: { fontSize: 12, color: '#94a3b8', fontWeight: '500' },
  checkMark: { fontSize: 18, color: BLUE, fontWeight: '700' },

  // Address cards
  addrCard: {
    padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8f0',
    marginBottom: 10, backgroundColor: '#fafafa',
  },
  addrCardSel: { borderColor: BLUE, backgroundColor: '#eff6ff' },
  addrRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8 },
  addrLabel: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
  defaultBadge: { backgroundColor: '#dbeafe', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  defaultBadgeTxt: { fontSize: 10, color: BLUE, fontWeight: '600' },
  addrStreet: { fontSize: 14, color: '#1e293b', marginBottom: 2 },
  addrCity: { fontSize: 13, color: '#64748b' },
  addrExtra: { fontSize: 12, color: '#94a3b8', marginTop: 2 },

  addBtn: {
    borderWidth: 1.5, borderColor: BLUE, borderRadius: 12, borderStyle: 'dashed',
    padding: 14, alignItems: 'center', marginTop: 4,
  },
  addBtnTxt: { color: BLUE, fontWeight: '600', fontSize: 15 },

  addForm: {
    backgroundColor: '#f8fafc', borderRadius: 12, padding: 16, marginTop: 8,
    borderWidth: 1, borderColor: '#e2e8f0', gap: 10,
  },
  addFormTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b', marginBottom: 4 },

  // Date picker
  dayScroll: { marginBottom: 4 },
  dayChip: {
    alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: 10, borderWidth: 1.5, borderColor: '#e2e8f0',
    backgroundColor: '#fafafa', marginRight: 8,
  },
  dayChipSel: { borderColor: BLUE, backgroundColor: BLUE },
  dayName: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  dayNameSel: { color: '#fff' },
  dayNum: { fontSize: 20, fontWeight: '700', color: '#1e293b', marginVertical: 2 },
  dayNumSel: { color: '#fff' },
  dayMon: { fontSize: 11, color: '#94a3b8' },
  dayMonSel: { color: '#bfdbfe' },

  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeChip: {
    paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8,
    borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#fafafa',
  },
  timeChipSel: { borderColor: BLUE, backgroundColor: BLUE },
  timeTxt: { fontSize: 14, fontWeight: '500', color: '#1e293b' },
  timeTxtSel: { color: '#fff' },

  // Hours picker
  hoursPicker: {
    backgroundColor: '#f8fafc', borderRadius: 12, padding: 20,
    alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#e2e8f0',
  },
  hoursLabel: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 16 },
  hoursRow: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  hoursBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: BLUE,
    alignItems: 'center', justifyContent: 'center',
  },
  hoursBtnTxt: { color: '#fff', fontSize: 24, lineHeight: 28, fontWeight: '300' },
  hoursValue: { fontSize: 36, fontWeight: '700', color: '#1e293b', minWidth: 80, textAlign: 'center' },
  hoursHint: { fontSize: 12, color: '#94a3b8', marginTop: 12 },

  // Summary
  summaryCard: {
    backgroundColor: '#f8fafc', borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  summaryTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b', marginBottom: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  summaryKey: { fontSize: 14, color: '#64748b', flex: 1 },
  summaryVal: { fontSize: 14, fontWeight: '500', color: '#1e293b', flex: 2, textAlign: 'right' },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 12 },
  totalPrice: { fontSize: 24, fontWeight: '800', color: BLUE },
  vatNote: { fontSize: 11, color: '#94a3b8', textAlign: 'center', marginTop: 8 },

  // Common
  input: {
    borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: '#1e293b',
    backgroundColor: '#fff',
  },
  footer: { padding: 16, paddingBottom: Platform.OS === 'ios' ? 32 : 16, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  btn: { backgroundColor: BLUE, borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  btnDisabled: { backgroundColor: '#cbd5e1' },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
