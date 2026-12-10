import { useState } from 'react';
import { Link, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton, AuthShell, FormField, FormMessage, Hairline } from '../../components/auth/auth-primitives';
import { GoogleAuthButton } from '../../components/auth/google-auth-button';
import { useAuth } from '../../features/auth/AuthProvider';
import { authApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';

export default function LoginScreen() {
  const { login, verifyLoginEmail, staffLogin } = useAuth();
  const { colors } = useTheme();
  const [mode, setMode] = useState('owner');
  const [subFlow, setSubFlow] = useState('none'); // none | verify_email | forgot_password | forgot_pin
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // A validation or sign-in error describes the last attempt; drop it once the user edits a field.
  const edit = (apply) => (value) => { apply(value); setError(''); };
  const styles = StyleSheet.create({
    tabs: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4, marginBottom: 18 },
    tab: { flex: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 9 },
    tabActive: { backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.border },
    tabText: { fontSize: 11, fontWeight: '700' },
    form: { gap: 15 },
    links: { marginTop: 20, alignItems: 'center' },
    signup: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 5 },
    staffHint: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginBottom: 4 },
    linkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    linkText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
    mutedLink: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  });

  const resetSubFlow = () => {
    setSubFlow('none');
    setOtpSent(false);
    setOtpCode('');
    setNewSecret('');
    setError('');
    setNotice('');
  };

  const submit = async () => {
    setError('');
    setNotice('');

    if (subFlow === 'verify_email') {
      if (!/^\d{6}$/.test(otpCode.trim())) return setError('Enter the 6-digit verification code sent to your email.');
      setBusy(true);
      try {
        await verifyLoginEmail({ email: email.trim().toLowerCase(), code: otpCode.trim() });
        router.replace('/');
      } catch (err) { setError(err?.message || 'Verification failed.'); }
      finally { setBusy(false); }
      return;
    }

    if (subFlow === 'forgot_password') {
      if (!email.trim()) return setError('Enter your registered email address.');
      setBusy(true);
      try {
        if (!otpSent) {
          const data = await authApi.forgotPassword({ email: email.trim().toLowerCase() });
          setOtpSent(true);
          setNotice(data?.message || 'Reset code sent to your email.');
        } else {
          if (!/^\d{6}$/.test(otpCode.trim()) || newSecret.length < 8) {
            return setError('Enter the 6-digit code and a new password (min 8 chars).');
          }
          const data = await authApi.resetPassword({
            email: email.trim().toLowerCase(),
            code: otpCode.trim(),
            newPassword: newSecret,
          });
          resetSubFlow();
          setNotice(data?.message || 'Password reset successfully. Sign in now.');
        }
      } catch (err) { setError(err?.message || "Couldn't reset password."); }
      finally { setBusy(false); }
      return;
    }

    if (subFlow === 'forgot_pin') {
      if (!phone.trim()) return setError('Enter your registered mobile number.');
      setBusy(true);
      try {
        if (!otpSent) {
          const data = await authApi.staffForgotPin({ phone: phone.trim() });
          setOtpSent(true);
          setNotice(data?.message || 'Reset code sent if an email is linked.');
        } else {
          if (!/^\d{6}$/.test(otpCode.trim()) || !/^\d{6}$/.test(newSecret.trim())) {
            return setError('Enter the 6-digit email code and a new 6-digit PIN.');
          }
          const data = await authApi.staffResetPin({
            phone: phone.trim(),
            code: otpCode.trim(),
            newPin: newSecret.trim(),
          });
          resetSubFlow();
          setNotice(data?.message || 'PIN reset successfully. Sign in now.');
        }
      } catch (err) { setError(err?.message || "Couldn't reset PIN."); }
      finally { setBusy(false); }
      return;
    }

    if (mode === 'owner' && (!email.trim() || !password)) return setError('Enter your email and password.');
    if (mode === 'staff' && (!phone.trim() || !/^\d{6}$/.test(pin))) return setError('Enter your mobile number and 6-digit PIN.');
    setBusy(true);
    try {
      if (mode === 'owner') await login({ email: email.trim().toLowerCase(), password });
      else await staffLogin({ phone: phone.trim(), pin });
      router.replace('/');
    } catch (err) {
      if (err?.code === 'EMAIL_NOT_VERIFIED') {
        setEmail(err?.data?.email || email.trim().toLowerCase());
        setSubFlow('verify_email');
        setOtpCode('');
        setNotice(err.message);
      } else {
        setError(err?.message || 'Sign in failed. Please try again.');
      }
    } finally { setBusy(false); }
  };

  const resendVerification = async () => {
    setError('');
    setNotice('');
    try {
      await authApi.resendVerification({ email: email.trim().toLowerCase() });
      setNotice('A fresh 6-digit verification code has been sent to your email.');
    } catch (err) { setError(err?.message || "Couldn't resend code."); }
  };

  const buttonTitle =
    subFlow === 'verify_email'
      ? 'Verify & Sign in'
      : subFlow === 'forgot_password'
        ? otpSent ? 'Reset Password' : 'Send Reset Code'
        : subFlow === 'forgot_pin'
          ? otpSent ? 'Reset PIN' : 'Send PIN Reset Code'
          : mode === 'owner' ? 'Sign in' : 'Sign in with PIN';

  return <AuthShell title="Welcome back" subtitle="Sign in to manage your restaurant branches, menu, and settings.">
    <View style={styles.tabs}>{['owner', 'staff'].map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: mode === item }} onPress={() => { setMode(item); resetSubFlow(); }} style={[styles.tab, mode === item && styles.tabActive]}><Text style={[styles.tabText, { color: mode === item ? colors.text : colors.textMuted }]}>{item === 'owner' ? 'Owner' : 'Staff / Manager'}</Text></Pressable>)}</View>
    <FormMessage tone="info">{notice}</FormMessage>
    <FormMessage>{error}</FormMessage>
    <View style={styles.form}>
      {subFlow === 'verify_email' ? (
        <>
          <Text style={styles.staffHint}>Verifying {email}</Text>
          <FormField label="6-digit Email Code" value={otpCode} onChangeText={edit((v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6)))} placeholder="123456" keyboardType="number-pad" maxLength={6} />
          <View style={styles.linkRow}>
            <Pressable onPress={resendVerification}><Text style={styles.linkText}>Resend code</Text></Pressable>
            <Pressable onPress={resetSubFlow}><Text style={styles.mutedLink}>Back to sign in</Text></Pressable>
          </View>
        </>
      ) : subFlow === 'forgot_password' ? (
        <>
          <FormField label="Registered email" value={email} onChangeText={edit(setEmail)} placeholder="owner@restaurant.com" keyboardType="email-address" editable={!otpSent} />
          {otpSent && (
            <>
              <FormField label="6-digit Reset Code" value={otpCode} onChangeText={edit((v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6)))} placeholder="123456" keyboardType="number-pad" maxLength={6} />
              <FormField label="New Password (min 8 chars)" value={newSecret} onChangeText={edit(setNewSecret)} placeholder="Enter new password" secureTextEntry />
            </>
          )}
          <Pressable onPress={resetSubFlow}><Text style={styles.mutedLink}>← Back to sign in</Text></Pressable>
        </>
      ) : subFlow === 'forgot_pin' ? (
        <>
          <Text style={styles.staffHint}>Enter your mobile number to receive a reset code on your registered email, or ask your Owner / Branch Manager to override your PIN.</Text>
          <FormField label="Mobile number" value={phone} onChangeText={edit(setPhone)} placeholder="+91 98765 00000" keyboardType="phone-pad" editable={!otpSent} />
          {otpSent && (
            <>
              <FormField label="6-digit Email Code" value={otpCode} onChangeText={edit((v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6)))} placeholder="123456" keyboardType="number-pad" maxLength={6} />
              <FormField label="New 6-digit PIN" value={newSecret} onChangeText={edit((v) => setNewSecret(v.replace(/\D/g, '').slice(0, 6)))} placeholder="••••••" keyboardType="number-pad" secureTextEntry maxLength={6} />
            </>
          )}
          <Pressable onPress={resetSubFlow}><Text style={styles.mutedLink}>← Back to PIN login</Text></Pressable>
        </>
      ) : mode === 'owner' ? (
        <>
          <FormField label="Email address" value={email} onChangeText={edit(setEmail)} placeholder="owner@restaurant.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <FormField label="Password" value={password} onChangeText={edit(setPassword)} placeholder="Enter your password" secureTextEntry autoComplete="current-password" textContentType="password" />
          <Pressable onPress={() => { setSubFlow('forgot_password'); setOtpSent(false); setError(''); setNotice(''); }} style={{ alignSelf: 'flex-end' }}>
            <Text style={styles.linkText}>Forgot password?</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.staffHint}>Use the mobile number and 6-digit PIN provided by your restaurant owner.</Text>
          <FormField label="Mobile number" value={phone} onChangeText={edit(setPhone)} placeholder="+91 98765 00000" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <FormField label="6-digit PIN" value={pin} onChangeText={edit((value) => setPin(value.replace(/\D/g, '').slice(0, 6)))} placeholder="••••••" keyboardType="number-pad" secureTextEntry maxLength={6} />
          <Pressable onPress={() => { setSubFlow('forgot_pin'); setOtpSent(false); setError(''); setNotice(''); }} style={{ alignSelf: 'flex-end' }}>
            <Text style={styles.linkText}>Forgot PIN?</Text>
          </Pressable>
        </>
      )}
      <AppButton title={buttonTitle} onPress={submit} loading={busy} style={{ marginTop: 3 }} />
    </View>
    {subFlow === 'none' && mode === 'owner' && <><Hairline label="or" /><GoogleAuthButton label="Continue with Google" onError={setError} /></>}
    {subFlow === 'none' && mode === 'owner' && <View style={styles.links}><Text style={{ color: colors.textMuted, fontSize: 12 }}>New restaurant owner?</Text><View style={styles.signup}><Link href="/(auth)/signup" asChild><Pressable accessibilityRole="link"><Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Create an account</Text></Pressable></Link></View></View>}
  </AuthShell>;
}
