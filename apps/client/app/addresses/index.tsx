import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, Platform, TextInput,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { getAddresses, createAddress, deleteAddress, setDefaultAddress } from '@blino/api/addresses';
import { getSession } from '@blino/api/auth';
import type { ClientAddress } from '@blino/types';

export default function AddressesScreen() {
  const [addresses, setAddresses] = useState<ClientAddress[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [label, setLabel] = useState('Dom');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postal, setPostal] = useState('');
  const [floor, setFloor] = useState('');
  const [notes, setNotes] = useState('');

  useFocusEffect(useCallback(() => {
    getSession().then(({ data }) => {
      if (data.session) {
        setUserId(data.session.user.id);
        load(data.session.user.id);
      }
    });
  }, []));

  async function load(uid: string) {
    setLoading(true);
    const { data } = await getAddresses(uid);
    if (data) setAddresses(data);
    setLoading(false);
  }

  function resetForm() {
    setLabel('Dom'); setStreet(''); setCity(''); setPostal(''); setFloor(''); setNotes('');
    setShowForm(false);
  }

  async function handleSave() {
    if (!street || !city || !postal) {
      Alert.alert('Uzupełnij dane', 'Ulica, miasto i kod pocztowy są wymagane.');
      return;
    }
    setSaving(true);
    const { error } = await createAddress(userId!, {
      label,
      street,
      city,
      postal_code: postal,
      floor,
      access_notes: notes,
      is_default: addresses.length === 0,
    });
    setSaving(false);
    if (error) { Alert.alert('Błąd', error.message); return; }
    resetForm();
    load(userId!);
  }

  async function handleDelete(id: string) {
    Alert.alert(
      'Usuń adres',
      'Czy na pewno chcesz usunąć ten adres?',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń', style: 'destructive',
          onPress: async () => {
            await deleteAddress(id);
            load(userId!);
          },
        },
      ]
    );
  }

  async function handleSetDefault(id: string) {
    await setDefaultAddress(userId!, id);
    load(userId!);
  }

  const renderItem = ({ item }: { item: ClientAddress }) => (
    <View style={s.card}>
      <View style={s.cardHeader}>
        <View style={s.labelRow}>
          <Text style={s.cardLabel}>{item.label}</Text>
          {item.is_default && (
            <View style={s.badge}><Text style={s.badgeTxt}>domyślny</Text></View>
          )}
        </View>
        <TouchableOpacity onPress={() => handleDelete(item.id)}>
          <Text style={s.deleteBtn}>🗑</Text>
        </TouchableOpacity>
      </View>

      <Text style={s.street}>{item.street}</Text>
      <Text style={s.city}>{item.postal_code} {item.city}</Text>
      {item.floor ? <Text style={s.extra}>Piętro / lokal: {item.floor}</Text> : null}
      {item.access_notes ? <Text style={s.extra}>📝 {item.access_notes}</Text> : null}

      {!item.is_default && (
        <TouchableOpacity style={s.defaultBtn} onPress={() => handleSetDefault(item.id)}>
          <Text style={s.defaultBtnTxt}>Ustaw jako domyślny</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Moje adresy</Text>
        <TouchableOpacity onPress={() => setShowForm(v => !v)} style={s.addHeaderBtn}>
          <Text style={s.addHeaderTxt}>{showForm ? '✕' : '+'}</Text>
        </TouchableOpacity>
      </View>

      {/* Add form */}
      {showForm && (
        <View style={s.form}>
          <TextInput style={s.input} placeholder="Nazwa (Dom, Biuro...)" value={label} onChangeText={setLabel} />
          <TextInput style={s.input} placeholder="Ulica i numer *" value={street} onChangeText={setStreet} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[s.input, { flex: 1 }]} placeholder="Kod *" value={postal} onChangeText={setPostal} keyboardType="numeric" />
            <TextInput style={[s.input, { flex: 2 }]} placeholder="Miasto *" value={city} onChangeText={setCity} />
          </View>
          <TextInput style={s.input} placeholder="Piętro / lokal" value={floor} onChangeText={setFloor} />
          <TextInput
            style={[s.input, { height: 72 }]}
            placeholder="Uwagi (kod, domofon...)"
            value={notes} onChangeText={setNotes} multiline
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={[s.btn, { flex: 1, backgroundColor: '#f1f5f9' }]} onPress={resetForm}>
              <Text style={[s.btnTxt, { color: '#64748b' }]}>Anuluj</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, { flex: 2 }]} onPress={handleSave} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Zapisz</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color="#2563EB" /></View>
      ) : addresses.length === 0 && !showForm ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>📍</Text>
          <Text style={s.emptyTitle}>Brak adresów</Text>
          <Text style={s.emptyDesc}>Dodaj adres, żeby szybciej zamawiać sprzątanie.</Text>
          <TouchableOpacity style={[s.btn, { marginTop: 16 }]} onPress={() => setShowForm(true)}>
            <Text style={s.btnTxt}>+ Dodaj adres</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const BLUE = '#2563EB';

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 56 : 32, paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backTxt: { fontSize: 20, color: '#1e293b' },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#1e293b' },
  addHeaderBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: BLUE,
    alignItems: 'center', justifyContent: 'center',
  },
  addHeaderTxt: { color: '#fff', fontSize: 20, lineHeight: 24, fontWeight: '300' },

  form: {
    backgroundColor: '#fff', padding: 16, gap: 10,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  input: {
    borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15,
    color: '#1e293b', backgroundColor: '#fff',
  },

  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 16,
    marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardLabel: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  badge: { backgroundColor: '#dbeafe', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  badgeTxt: { fontSize: 10, color: BLUE, fontWeight: '600' },
  deleteBtn: { fontSize: 18, opacity: 0.6 },

  street: { fontSize: 15, color: '#1e293b', marginBottom: 2 },
  city: { fontSize: 13, color: '#64748b', marginBottom: 4 },
  extra: { fontSize: 12, color: '#94a3b8', marginTop: 2 },

  defaultBtn: {
    marginTop: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9',
    paddingTop: 10, alignItems: 'center',
  },
  defaultBtnTxt: { fontSize: 13, color: BLUE, fontWeight: '600' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b', marginBottom: 6 },
  emptyDesc: { fontSize: 14, color: '#64748b', textAlign: 'center' },

  btn: { backgroundColor: BLUE, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  btnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
