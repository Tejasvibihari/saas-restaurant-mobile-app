import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton, AuthShell, FormField, FormMessage, Hairline } from '../../components/auth/auth-primitives';
import { GoogleAuthButton } from '../../components/auth/google-auth-button';
import { authApi } from '../../services/api';
import { useAuth } from '../../features/auth/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';

function parseIdentifier(raw) {
  const input = String(raw || '').trim();
  if (input.includes('@')) {
    const value = input.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254 ? { type: 'email', value } : { error: 'Enter a valid email address.' };
  }
  const value = input.replace(/[\s\-().]/g, '');
  return /^\+?\d{7,15}$/.test(value) ? { type: 'phone', value } : { error: 'Enter a valid email or mobile number.' };
}

export default function SignupScreen() {
  const { completeSignup } = useAuth();
  const { colors } = useTheme();
  const [phase, setPhase] = useState('details');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [identifier, setIdentifier] = useState(null);
  const [code, setCode] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = StyleSheet.create({ footer: { alignItems: 'center', gap: 7, marginTop: 20 }, footerCopy: { color: colors.textMuted, fontSize: 12 }, show: { alignSelf: 'flex-end', paddingVertical: 4 }, showText: { color: colors.accent, fontSize: 12, fontWeight: '700' }, codeHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: 15 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, resend: { padding: 7 }, phase: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 10 } });

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const run = async (task) => {
    setError(''); setBusy(true);
    try { await task(); } catch (err) { setError(err?.message || 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  };
  const requestCode = () => {
    if (!name.trim()) return setError('Enter your full name.');
    const parsed = parseIdentifier(contact);
    if (parsed.error) return setError(parsed.error);
    return run(async () => { const result = await authApi.requestSignupOtp({ name: name.trim(), identifier: parsed }); setIdentifier(parsed); setCode(''); setResendIn(result?.resendInSeconds ?? 30); setPhase('otp'); });
  };
  const verifyCode = () => {
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit verification code.');
    return run(async () => { const result = await authApi.verifySignupOtp({ identifier, code }); setVerificationToken(result?.verificationToken || ''); setPhase('password'); });
  };
  const resendCode = () => run(async () => { const result = await authApi.requestSignupOtp({ name: name.trim(), identifier }); setCode(''); setResendIn(result?.resendInSeconds ?? 30); });
  const createAccount = () => {
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password.length > 72) return setError('Password must be 72 characters or fewer.');
    return run(() => completeSignup({ name: name.trim(), identifier, verificationToken, password }));
  };

  const title = phase === 'details' ? 'Create your account' : phase === 'otp' ? (identifier?.type === 'email' ? 'Verify your email' : 'Verify your mobile number') : 'Create a password';
  const subtitle = phase === 'details' ? 'Start your restaurant workspace with an owner account.' : phase === 'otp' ? `Enter the 6-digit code sent to ${identifier?.value || 'your contact'}.` : 'Use this password with your email or mobile number to sign in.';

  return <AuthShell title={title} subtitle={subtitle}>
    <Text style={styles.phase}>{phase === 'details' ? 'ACCOUNT DETAILS' : phase === 'otp' ? 'VERIFY CONTACT' : 'SECURE YOUR ACCOUNT'}</Text>
    <FormMessage>{error}</FormMessage>
    <View style={{ gap: 15 }}>
      {phase === 'details' && <><FormField label="Full name" value={name} onChangeText={setName} placeholder="Your full name" autoCapitalize="words" autoComplete="name" textContentType="name" /><FormField label="Email or mobile number" value={contact} onChangeText={setContact} placeholder="you@example.com or +91 98765 43210" autoCapitalize="none" /></>}
      {phase === 'otp' && <><Text style={styles.codeHint}>We’ll use this code to verify your owner account. The code stays valid for a limited time.</Text><FormField label="6-digit code" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" keyboardType="number-pad" maxLength={6} /><View style={styles.row}><Pressable disabled={resendIn > 0 || busy} onPress={resendCode} style={styles.resend}><Text style={{ color: resendIn > 0 || busy ? colors.textMuted : colors.accent, fontWeight: '700', fontSize: 12 }}>{resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}</Text></Pressable><Pressable onPress={() => { setPhase('details'); setError(''); }} style={styles.resend}><Text style={{ color: colors.textMuted, fontSize: 12 }}>Change contact</Text></Pressable></View></>}
      {phase === 'password' && <><View><FormField label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry={!showPassword} autoComplete="new-password" textContentType="newPassword" /><Pressable onPress={() => setShowPassword((value) => !value)} style={styles.show}><Text style={styles.showText}>{showPassword ? 'Hide password' : 'Show password'}</Text></Pressable><Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 2 }}>Use 8 or more characters. A mix of letters, numbers, and symbols is stronger.</Text></View></>}
      <AppButton title={phase === 'details' ? 'Send verification code' : phase === 'otp' ? 'Verify code' : 'Create account'} onPress={phase === 'details' ? requestCode : phase === 'otp' ? verifyCode : createAccount} loading={busy} />
    </View>
    {phase === 'details' && <><Hairline label="or" /><GoogleAuthButton label="Sign up with Google" onError={setError} /></>}
    <View style={styles.footer}><Text style={styles.footerCopy}>Already have an account?</Text><Link href="/(auth)/login" asChild><Pressable accessibilityRole="link"><Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700' }}>Sign in</Text></Pressable></Link></View>
  </AuthShell>;
}
