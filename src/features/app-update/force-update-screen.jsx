import { useEffect } from 'react';
import { AppState, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/auth/auth-primitives';
import { useTheme } from '../../theme/ThemeProvider';
import { openStore, releaseNoteLines } from './open-store';

/** Rendered instead of the whole app, so no screen or API call can run behind it. */
export function ForceUpdateScreen({ update, onResume }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const notes = releaseNoteLines(update, 10);

  useEffect(() => { SplashScreen.hideAsync().catch(() => {}); }, []);

  // The Android back button must not escape this screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Re-check as soon as the user comes back from the store.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') onResume?.(); });
    return () => sub.remove();
  }, [onResume]);

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 },
    body: { flex: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center' },
    kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', marginBottom: 8 },
    title: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 10 },
    subtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 22, marginBottom: 20 },
    notes: { maxHeight: 240, flexGrow: 0 },
    note: { color: colors.text, fontSize: 14, lineHeight: 21 },
    footer: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  });

  const subtitle = update.currentVersion
    ? `Version ${update.currentVersion} is no longer supported. Update to v${update.latestVersion} to keep using Bill Settle.`
    : `Update to v${update.latestVersion} to keep using Bill Settle.`;

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.body}>
        <Text style={styles.kicker}>Update required</Text>
        <Text style={styles.title}>{update.title || 'Please update the app'}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        {notes.length > 0 && (
          <ScrollView style={styles.notes}>
            {notes.map((line, i) => <Text key={i} style={styles.note}>•  {line}</Text>)}
          </ScrollView>
        )}
      </View>
      <View style={styles.footer}>
        <AppButton title="Update now" onPress={() => openStore(update.storeUrl)} />
      </View>
    </View>
  );
}
