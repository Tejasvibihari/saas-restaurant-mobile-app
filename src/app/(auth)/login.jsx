import { useState } from 'react';
import { Link, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton, AuthShell, FormField, FormMessage, Hairline } from '../../components/auth/auth-primitives';
import { GoogleAuthButton } from '../../components/auth/google-auth-button';
import { useAuth } from '../../features/auth/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';

export default function LoginScreen() {
  const { login, staffLogin } = useAuth();
  const { colors } = useTheme();
  const [mode, setMode] = useState('owner');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = StyleSheet.create({ tabs: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4, marginBottom: 18 }, tab: { flex: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 9 }, tabActive: { backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.border }, tabText: { fontSize: 11, fontWeight: '700' }, form: { gap: 15 }, links: { marginTop: 20, alignItems: 'center' }, signup: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 5 }, staffHint: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginBottom: 12 } });

  const submit = async () => {
    setError('');
    if (mode === 'owner' && (!email.trim() || !password)) return setError('Enter your email and password.');
    if (mode === 'staff' && (!phone.trim() || !/^\d{6}$/.test(pin))) return setError('Enter your mobile number and 6-digit PIN.');
    setBusy(true);
    try {
      if (mode === 'owner') await login({ email: email.trim().toLowerCase(), password });
      else await staffLogin({ phone: phone.trim(), pin });
      router.replace('/');
    } catch (err) { setError(err?.message || 'Sign in failed. Please try again.'); }
    finally { setBusy(false); }
  };

  return <AuthShell title="Welcome back" subtitle="Sign in to manage your restaurant branches, menu, and settings.">
    <View style={styles.tabs}>{['owner', 'staff'].map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: mode === item }} onPress={() => { setMode(item); setError(''); }} style={[styles.tab, mode === item && styles.tabActive]}><Text style={[styles.tabText, { color: mode === item ? colors.text : colors.textMuted }]}>{item === 'owner' ? 'Owner' : 'Staff / Manager'}</Text></Pressable>)}</View>
    <FormMessage>{error}</FormMessage>
    <View style={styles.form}>
      {mode === 'owner' ? <><FormField label="Email address" value={email} onChangeText={setEmail} placeholder="owner@restaurant.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" /><FormField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry autoComplete="current-password" textContentType="password" /></> : <><Text style={styles.staffHint}>Use the mobile number and 6-digit PIN provided by your restaurant owner.</Text><FormField label="Mobile number" value={phone} onChangeText={setPhone} placeholder="+91 98765 00000" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" /><FormField label="6-digit PIN" value={pin} onChangeText={(value) => setPin(value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" keyboardType="number-pad" secureTextEntry maxLength={6} /> </>}
      <AppButton title={mode === 'owner' ? 'Sign in' : 'Sign in with PIN'} onPress={submit} loading={busy} style={{ marginTop: 3 }} />
    </View>
    {mode === 'owner' && <><Hairline label="or" /><GoogleAuthButton label="Continue with Google" onError={setError} /></>}
    {mode === 'owner' && <View style={styles.links}><Text style={{ color: colors.textMuted, fontSize: 12 }}>New restaurant owner?</Text><View style={styles.signup}><Link href="/(auth)/signup" asChild><Pressable accessibilityRole="link"><Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Create an account</Text></Pressable></Link></View></View>}
  </AuthShell>;
}
