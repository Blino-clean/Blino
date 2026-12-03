import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Switch, Alert, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { supabase, signOut, updateCleanerProfile } from '@blino/api';
import type { Profile, CleanerProfile } from '@blino/types';

const LANGUAGES = [
  { code: 'pl', label: 'PL 🇵🇱' },
  { code: 'uk', label: 'UA 🇺🇦' },
  { code: 'en', label: 'EN 🇬🇧' },
  { code: 'ru', label: 'RU 🇷🇺' },
];

export default function CleanerProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cp, setCp] = useState<CleanerProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [languages, setLanguages] = useState<string[]>(['pl']);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      const { data: cleanerProf } = await supabase.from('cleaner_profiles').select('*').eq('user_id', user.id).single();
      if (prof) { setProfile(prof); setFullName(prof.full_name || ''); setPhone(prof.phone || ''); }
      if (cleanerProf) {
        setCp(cleanerProf);
        setBio(cleanerProf.bio || '');
        setExperienceYears(String(cleanerProf.experience_years || 0));
        setLanguages(cleanerProf.languages || ['pl']);
        setIsActive(cleanerProf.is_active);
      }
      setLoading(false);
    }
    load();
  }, []);

  function toggleLanguage(code: string) {
    setLanguages(prev => prev.includes(code) ? prev.filter(l => l !== code) : [...prev, code]);
  }

  async function handleSave() {
    if (!profile || !cp) return;
    setSaving(true);
    try {
      await supabase.from('profiles').update({ full_name: fullName.trim(), phone: phone.trim() }).eq('id', profile.id);
      await updateCleanerProfile(profile.id, {
        bio: bio.trim(),
        experience_years: parseInt(experienceYears) || 0,
        languages,
        is_active: isActive,
      });
      Alert.alert('Zapisano', 'Profil zaktualizowany.');
    } catch (e: any) {
      Alert.alert('Błąd', e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    Alert.alert('Wyloguj się', 'Czy na pewno?', [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Wyloguj', style: 'destructive', onPress: async () => { await signOut(); router.replace('/auth/login'); } },
    ]);
  }

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#2563EB" /></View>;

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{fullName.charAt(0).toUpperCase() || '?'}</Text>
        </View>
        <Text style={styles.name}>{fullName || 'Twoje konto'}</Text>
        <View style={styles.ratingRow}>
          <Text style={styles.rating}>⭐ {cp?.rating?.toFixed(1) || '—'}</Text>
          <Text style={styles.jobs}> · {cp?.total_jobs || 0} zleceń</Text>
          {cp?.is_verified && <View style={styles.verifiedBadge}><Text style={styles.verifiedText}>✓ Zweryfikowana</Text></View>}
        </View>
      </View>

      {/* Active toggle */}
      <View style={styles.section}>
        <View style={styles.row}>
          <View>
            <Text style={styles.rowTitle}>Dostępna na zlecenia</Text>
            <Text style={styles.rowSub}>Wyłącz, jeśli nie chcesz przyjmować nowych zleceń</Text>
          </View>
          <Switch value={isActive} onValueChange={setIsActive} trackColor={{ true: '#2563EB' }} />
        </View>
      </View>

      {/* Personal data */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Dane osobowe</Text>
        <View style={styles.field}>
          <Text style={styles.label}>Imię i nazwisko</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholderTextColor="#aaa" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Telefon</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholderTextColor="#aaa" />
        </View>
      </View>

      {/* Bio */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Twój opis</Text>
        <Text style={styles.bioHint}>Widoczny dla klientów przed rezerwacją</Text>
        <TextInput
          style={[styles.input, styles.bioInput]}
          value={bio}
          onChangeText={setBio}
          multiline
          numberOfLines={4}
          placeholder="Opisz swoje doświadczenie i podejście do pracy..."
          placeholderTextColor="#aaa"
        />
      </View>

      {/* Experience */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Doświadczenie</Text>
        <View style={styles.field}>
          <Text style={styles.label}>Lata doświadczenia</Text>
          <TextInput
            style={styles.input}
            value={experienceYears}
            onChangeText={setExperienceYears}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor="#aaa"
          />
        </View>
      </View>

      {/* Languages */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Języki</Text>
        <View style={styles.langRow}>
          {LANGUAGES.map(lang => (
            <TouchableOpacity
              key={lang.code}
              style={[styles.langChip, languages.includes(lang.code) && styles.langChipActive]}
              onPress={() => toggleLanguage(lang.code)}
            >
              <Text style={[styles.langText, languages.includes(lang.code) && styles.langTextActive]}>
                {lang.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Save */}
      <View style={styles.section}>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Zapisz profil</Text>}
        </TouchableOpacity>
      </View>

      {/* Sign out */}
      <View style={styles.section}>
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Wyloguj się</Text>
        </TouchableOpacity>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { backgroundColor: '#fff', alignItems: 'center', paddingTop: 56, paddingBottom: 24 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarText: { fontSize: 28, fontWeight: '700', color: '#fff' },
  name: { fontSize: 18, fontWeight: '700', color: '#111827' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  rating: { fontSize: 14, color: '#374151', fontWeight: '600' },
  jobs: { fontSize: 13, color: '#6b7280' },
  verifiedBadge: { backgroundColor: '#d1fae5', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  verifiedText: { fontSize: 11, color: '#065f46', fontWeight: '600' },
  section: { backgroundColor: '#fff', marginTop: 12, paddingHorizontal: 20, paddingVertical: 16 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
  rowSub: { fontSize: 12, color: '#9ca3af', marginTop: 2, maxWidth: 240 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#111827', backgroundColor: '#f9fafb' },
  bioHint: { fontSize: 12, color: '#9ca3af', marginBottom: 8 },
  bioInput: { height: 100, textAlignVertical: 'top', borderColor: '#2563EB', borderWidth: 2 },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  langChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: '#e5e7eb', backgroundColor: '#f9fafb' },
  langChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563EB' },
  langText: { fontSize: 14, color: '#6b7280', fontWeight: '500' },
  langTextActive: { color: '#2563EB', fontWeight: '700' },
  saveBtn: { backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  signOutBtn: { borderWidth: 1.5, borderColor: '#ef4444', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  signOutText: { color: '#ef4444', fontSize: 15, fontWeight: '700' },
});
