import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { Link, router } from 'expo-router';
import { signUp } from '@blino/api';

export default function CleanerRegisterScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    if (!fullName || !email || !phone || !password || !confirm) {
      Alert.alert('Uzupełnij dane', 'Wszystkie pola są wymagane.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Hasło za krótkie', 'Hasło musi mieć co najmniej 8 znaków.');
      return;
    }
    if (password !== confirm) {
      Alert.alert('Hasła się różnią', 'Powtórz hasło poprawnie.');
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim().toLowerCase(), password, fullName.trim(), 'cleaner');
      Alert.alert(
        'Konto utworzone!',
        'Sprawdź swoją skrzynkę e-mail i potwierdź rejestrację. Twoje konto zostanie zweryfikowane przez nasz zespół przed pierwszym zleceniem.',
        [{ text: 'OK', onPress: () => router.replace('/auth/login') }]
      );
    } catch (e: any) {
      Alert.alert('Błąd rejestracji', e.message || 'Spróbuj ponownie.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.logo}>blino</Text>
          <View style={styles.badge}><Text style={styles.badgeText}>Dołącz jako sprzątaczka</Text></View>
        </View>

        <View style={styles.form}>
          <Text style={styles.title}>Rejestracja</Text>
          <Text style={styles.sub}>Zarabiaj na swoich warunkach. Ty wybierasz zlecenia.</Text>

          <View style={styles.infoBox}>
            <Text style={styles.infoText}>💰 Zarabiasz 82% wartości każdego zlecenia</Text>
            <Text style={styles.infoText}>📅 Sam/a decydujesz o dostępności</Text>
            <Text style={styles.infoText}>📱 Wszystko przez aplikację</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Imię i nazwisko</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Anna Kowalska"
              placeholderTextColor="#aaa"
              autoCapitalize="words"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>E-mail</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="twoj@email.pl"
              placeholderTextColor="#aaa"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Telefon</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="+48 500 000 000"
              placeholderTextColor="#aaa"
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Hasło</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Min. 8 znaków"
              placeholderTextColor="#aaa"
              secureTextEntry
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Powtórz hasło</Text>
            <TextInput
              style={styles.input}
              value={confirm}
              onChangeText={setConfirm}
              placeholder="••••••••"
              placeholderTextColor="#aaa"
              secureTextEntry
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Zarejestruj się</Text>}
          </TouchableOpacity>

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Masz już konto? </Text>
            <Link href="/auth/login" asChild>
              <TouchableOpacity>
                <Text style={styles.loginLink}>Zaloguj się</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#fff' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', marginBottom: 32 },
  logo: { fontSize: 48, fontWeight: '800', color: '#2563EB', letterSpacing: -2 },
  badge: { backgroundColor: '#eff6ff', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8 },
  badgeText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },
  form: {},
  title: { fontSize: 24, fontWeight: '700', color: '#111827', marginBottom: 4 },
  sub: { fontSize: 14, color: '#6b7280', marginBottom: 16 },
  infoBox: { backgroundColor: '#f0fdf4', borderRadius: 12, padding: 14, marginBottom: 20, gap: 6 },
  infoText: { fontSize: 13, color: '#166534' },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#111827',
    backgroundColor: '#f9fafb',
  },
  button: {
    backgroundColor: '#2563EB', borderRadius: 12,
    paddingVertical: 16, alignItems: 'center', marginTop: 8, marginBottom: 24,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  loginRow: { flexDirection: 'row', justifyContent: 'center' },
  loginText: { fontSize: 14, color: '#6b7280' },
  loginLink: { fontSize: 14, color: '#2563EB', fontWeight: '600' },
});
