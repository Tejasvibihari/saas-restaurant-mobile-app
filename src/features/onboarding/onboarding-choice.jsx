import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton, FormMessage } from '../../components/auth/auth-primitives';
import { getAdminWebUrl, openAdminWeb } from '../../components/web-only-screen';
import { useAuth } from '../auth/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * First screen after sign-up (email/mobile or Google) while the restaurant setup is
 * unfinished: finish onboarding here in the app, or in the web admin.
 */
export function OnboardingChoice({ onContinueInApp, onSignOut }) {
  const { user, refresh } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [openedWeb, setOpenedWeb] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const openedWebRef = useRef(false);

  const resumed = user?.onboarding?.currentStep && user.onboarding.currentStep !== 'restaurant';
  const firstName = String(user?.name || '').trim().split(/\s+/)[0];
  const signInHint = user?.email || user?.phone || '';

  const checkStatus = async () => {
    setChecking(true);
    setNotice('');
    try {
      const next = await refresh();
      // When onboarding is now complete, the onboarding route redirects to the dashboard.
      if (next?.onboarding && next.onboarding.isComplete !== true) {
        setNotice('Setup isn’t finished yet. Complete it in the browser, or continue here in the app.');
      }
    } finally {
      setChecking(false);
    }
  };

  // Coming back from the browser: pick up onboarding finished on the web.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && openedWebRef.current) refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const openBrowser = async () => {
    openedWebRef.current = true;
    setOpenedWeb(true);
    setNotice('');
    await openAdminWeb('/onboarding');
  };

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
    column: { width: '100%', maxWidth: 520, alignSelf: 'center' },
    badge: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
    title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
    subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 22 },
    card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 20, padding: 18, gap: 12 },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
    step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    stepText: { flex: 1, color: colors.textMuted, fontSize: 13, lineHeight: 19 },
    actions: { gap: 10, marginTop: 20 },
    hint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4 },
    link: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 12 },
    linkText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
    mutedLinkText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  });

  const steps = ['Restaurant details and your first branch', 'Branch manager and starter menu', 'Theme and free trial'];

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} animated />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.column}>
          <View style={styles.badge}><Ionicons name={resumed ? 'construct-outline' : 'checkmark-circle-outline'} size={28} color={colors.accent} /></View>
          <Text style={styles.title}>{resumed ? 'Finish setting up your restaurant' : `Account created${firstName ? `, ${firstName}` : ''}`}</Text>
          <Text style={styles.subtitle}>
            {resumed
              ? 'Your progress is saved. Pick up where you left off in the app or in your browser.'
              : 'One more step: set up your restaurant. It takes a few minutes, and you can do it here or in your browser.'}
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>What you’ll set up</Text>
            {steps.map((item) => (
              <View key={item} style={styles.step}>
                <Ionicons name="ellipse" size={7} color={colors.accent} style={{ marginTop: 6 }} />
                <Text style={styles.stepText}>{item}</Text>
              </View>
            ))}
          </View>

          <FormMessage tone="info">{notice}</FormMessage>

          <View style={styles.actions}>
            <AppButton title="Complete Onboarding" onPress={onContinueInApp} />
            <AppButton
              title="Continue in browser"
              variant="secondary"
              onPress={openBrowser}
              leftIcon={<Ionicons name="open-outline" size={17} color={colors.accent} />}
            />
            <Text style={styles.hint}>
              Opens {getAdminWebUrl('/onboarding').replace(/^https?:\/\//, '')}
              {signInHint ? `. Sign in there with ${signInHint}.` : '.'}
            </Text>
          </View>

          {openedWeb && (
            <Pressable accessibilityRole="button" disabled={checking} onPress={checkStatus} style={styles.link}>
              <Text style={styles.linkText}>{checking ? 'Checking…' : 'I finished in the browser'}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.link}>
            <Text style={styles.mutedLinkText}>Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
