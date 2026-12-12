import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { OpenWebButton } from '../../components/web-only-screen';
import { AlertModal, ConfirmationModal } from '../../components/ui/FeedbackDialogs';
import { LoadingOverlay } from '../../components/ui/Spinner';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../../features/auth/AuthProvider';
import { authApi, settingsApi } from '../../services/api';
import { radius } from '../../theme/tokens';
import { getPushStatus, retryPushRegistration, subscribePushStatus } from '../../services/notifications/order-notifications';

export default function SettingsRoute() {
  const { colors, isDark, toggleTheme, primaryColor, applyAppearance } = useTheme();
  const { user, logout } = useAuth();
  const [dialog, setDialog] = useState(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pushStatus, setPushStatusState] = useState(getPushStatus);
  useEffect(() => subscribePushStatus(setPushStatusState), []);
  const hasLoginPin = user?.userType === 'staff' || user?.userType === 'branch_manager';
  const styles = StyleSheet.create({ group: { gap: 12 }, row: { minHeight: 54, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.surfaceMuted, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, rowTitle: { color: colors.text, fontSize: 13, fontWeight: '700' }, rowHint: { color: colors.textMuted, fontSize: 11, marginTop: 3 }, switch: { borderRadius: radius.pill, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 7 }, switchText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' }, swatchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, swatch: { width: 22, height: 22, borderRadius: 7, backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.border }, demoButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }, demoText: { color: colors.text, fontSize: 12, fontWeight: '700' }, stack: { gap: 9 }, pinInput: { height: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, paddingHorizontal: 12, color: colors.text, fontSize: 13 } });
  const previewLoading = () => { setLoading(true); setTimeout(() => setLoading(false), 1300); };
  const handleChangePin = async () => {
    setPinErr('');
    setPinMsg('');
    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
      setPinErr('Enter your current and new 6-digit PIN.');
      return;
    }
    setSavingPin(true);
    try {
      const res = await authApi.changePin({ currentPin, newPin });
      setPinMsg(res?.message || 'PIN updated successfully.');
      setCurrentPin('');
      setNewPin('');
    } catch (err) {
      setPinErr(err?.message || "Couldn't update PIN.");
    } finally {
      setSavingPin(false);
    }
  };
  const syncAppearance = async () => {
    setSyncing(true);
    try {
      const data = await settingsApi.get();
      if (data?.settings?.appearance) applyAppearance(data.settings.appearance);
    } catch { /* ignore */ }
    finally { setSyncing(false); }
  };

  return <View>
    <PageHeader eyebrow="PREFERENCES" title="Settings" description="Personalize your mobile session or open full workspace settings on the web." />
    <View style={styles.stack}>
      <SectionCard title="Full Settings on Web">
        <View style={styles.group}>
          <Text style={styles.rowHint}>Manage brand colors, logos, billing, notifications, and security on the Web Admin Portal.</Text>
          <OpenWebButton webPath="/settings" label="Open Settings on Web" />
        </View>
      </SectionCard>
      <SectionCard title="Push Notifications">
        <View style={styles.group}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{pushStatus.state === 'ok' ? 'Registered' : pushStatus.state === 'error' ? 'Not working' : pushStatus.state === 'working' ? 'Registering…' : 'Not registered'}</Text>
              <Text selectable style={[styles.rowHint, pushStatus.state === 'error' ? { color: colors.danger } : null]}>{pushStatus.detail}</Text>
            </View>
            <Pressable accessibilityRole="button" disabled={pushStatus.state === 'working'} onPress={() => { retryPushRegistration(); }} style={[styles.switch, { opacity: pushStatus.state === 'working' ? 0.6 : 1 }]}>
              <Text style={styles.switchText}>RETRY</Text>
            </Pressable>
          </View>
          <Text style={styles.rowHint}>Order alerts arrive when the app is closed only while this device is registered.</Text>
        </View>
      </SectionCard>
      <SectionCard title="Appearance"><View style={styles.group}><View style={styles.row}><View><Text style={styles.rowTitle}>Color theme</Text><Text style={styles.rowHint}>Choose a theme for this session</Text></View><Pressable accessibilityRole="switch" accessibilityState={{ checked: isDark }} onPress={toggleTheme} style={styles.switch}><Text style={styles.switchText}>{isDark ? 'DARK' : 'LIGHT'}</Text></Pressable></View><View style={styles.row}><View><Text style={styles.rowTitle}>Primary accent color</Text><Text style={styles.rowHint}>{primaryColor}</Text></View><View style={styles.swatchRow}><View style={styles.swatch} /><Pressable accessibilityRole="button" onPress={syncAppearance} style={styles.switch}><Text style={styles.switchText}>{syncing ? 'SYNCING…' : 'SYNC'}</Text></Pressable></View></View><Text style={styles.rowHint}>New sessions follow your device appearance until a theme is selected.</Text></View></SectionCard>
      <SectionCard title="Reusable feedback components"><View style={styles.stack}><Pressable accessibilityRole="button" style={styles.demoButton} onPress={() => setDialog('alert')}><Text style={styles.demoText}>Preview alert dialog</Text></Pressable><Pressable accessibilityRole="button" style={styles.demoButton} onPress={() => setDialog('confirm')}><Text style={styles.demoText}>Preview confirmation dialog</Text></Pressable><Pressable accessibilityRole="button" style={styles.demoButton} onPress={previewLoading}><Text style={styles.demoText}>Preview loading overlay</Text></Pressable></View></SectionCard>
      {hasLoginPin && (
        <SectionCard title="Reset My 6-digit PIN">
          <View style={styles.group}>
            <Text style={styles.rowHint}>Update your login PIN. Your Owner or Branch Manager can also override it anytime.</Text>
            {pinErr ? <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>{pinErr}</Text> : null}
            {pinMsg ? <Text style={{ color: colors.success, fontSize: 12, fontWeight: '700' }}>{pinMsg}</Text> : null}
            <TextInput value={currentPin} onChangeText={(v) => setCurrentPin(v.replace(/\D/g, '').slice(0, 6))} placeholder="Current 6-digit PIN" placeholderTextColor={colors.textMuted} keyboardType="number-pad" secureTextEntry maxLength={6} style={styles.pinInput} />
            <TextInput value={newPin} onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 6))} placeholder="New 6-digit PIN" placeholderTextColor={colors.textMuted} keyboardType="number-pad" secureTextEntry maxLength={6} style={styles.pinInput} />
            <Pressable disabled={savingPin} onPress={handleChangePin} style={[styles.switch, { alignSelf: 'flex-start', opacity: savingPin ? 0.6 : 1 }]}>
              <Text style={styles.switchText}>{savingPin ? 'UPDATING…' : 'UPDATE PIN'}</Text>
            </Pressable>
          </View>
        </SectionCard>
      )}
      <SectionCard title="Account"><Pressable accessibilityRole="button" style={styles.demoButton} onPress={async () => { await logout(); router.replace('/(auth)/login'); }}><Text style={[styles.demoText, { color: colors.danger }]}>Sign out</Text></Pressable></SectionCard>
    </View>
    <AlertModal visible={dialog === 'alert'} title="Changes saved" message="Your restaurant preferences are up to date." onClose={() => setDialog(null)} />
    <ConfirmationModal visible={dialog === 'confirm'} title="Archive this menu item?" message="The item will no longer appear in the active menu." confirmLabel="Archive item" destructive onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)} />
    <LoadingOverlay visible={loading} label="Saving preferences…" />
  </View>;
}
