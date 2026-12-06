import { Redirect, Slot } from 'expo-router';
import { AppShell } from '../../components/layout/app-shell';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth, needsOnboarding } from '../../features/auth/AuthProvider';

export default function AppLayout() {
  const { status, user } = useAuth();
  if (status === 'loading') return <Spinner size="large" label="Checking your account…" />;
  if (status !== 'authenticated') return <Redirect href="/(auth)/login" />;
  if (needsOnboarding(user)) return <Redirect href="/onboarding" />;
  return (
    <AppShell>
      <Slot />
    </AppShell>
  );
}
