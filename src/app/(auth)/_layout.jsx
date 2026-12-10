import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth, needsOnboarding } from '../../features/auth/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';

export default function AuthLayout() {
  const { status, user } = useAuth();
  const { colors, isDark } = useTheme();
  if (status === 'loading') return <Spinner size="large" label="Restoring your session…" />;
  if (status === 'authenticated') return <Redirect href={needsOnboarding(user) ? '/onboarding' : '/'} />;
  // Auth screens sit on the plain page background, not the accent header, so the
  // status bar content must contrast with the background instead of the accent.
  return <>
    <StatusBar style={isDark ? 'light' : 'dark'} animated />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
  </>;
}
