import { Redirect, Stack } from 'expo-router';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth, needsOnboarding } from '../../features/auth/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';

export default function AuthLayout() {
  const { status, user } = useAuth();
  const { colors } = useTheme();
  if (status === 'loading') return <Spinner size="large" label="Restoring your session…" />;
  if (status === 'authenticated') return <Redirect href={needsOnboarding(user) ? '/onboarding' : '/'} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
