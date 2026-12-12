import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { AuthProvider, useAuth } from '../features/auth/AuthProvider';
import { AppUpdateGate } from '../features/app-update/app-update-gate';

SplashScreen.preventAutoHideAsync().catch(() => {});

function isLightColor(hex) {
  if (typeof hex !== 'string' || !hex.startsWith('#')) return false;
  const clean = hex.slice(1);
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

function AppNavigator() {
  const { colors } = useTheme();
  const { status } = useAuth();
  const statusBarStyle = isLightColor(colors.accent) ? 'dark' : 'light';

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  return <>
    <StatusBar style={statusBarStyle} backgroundColor={colors.accent} animated />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="(app)" />
    </Stack>
  </>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider><AppUpdateGate><AuthProvider><AppNavigator /></AuthProvider></AppUpdateGate></ThemeProvider>
    </SafeAreaProvider>
  );
}
