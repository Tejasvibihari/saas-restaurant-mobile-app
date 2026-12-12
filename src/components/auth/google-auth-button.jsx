import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { router } from 'expo-router';
import { needsOnboarding, useAuth } from '../../features/auth/AuthProvider';
import { AppButton } from './auth-primitives';

let googleSignInModule;
let googleIsConfigured = false;

export function GoogleAuthButton({ label = 'Continue with Google', onError }) {
  const [busy, setBusy] = useState(false);
  const { loginWithGoogle } = useAuth();

  if (Platform.OS === 'web') return null;

  const signIn = async () => {
    onError?.('');
    setBusy(true);
    try {
      if (Platform.OS === 'ios' && !process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID) {
        throw new Error('Google sign-in on iPhone needs an iOS OAuth client ID configured in the app.');
      }

      const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      if (!webClientId) throw new Error('Google sign-in is not configured. Add the web OAuth client ID to the mobile app environment.');

      googleSignInModule ??= await import('@react-native-google-signin/google-signin');
      const { GoogleSignin, isSuccessResponse, isCancelledResponse } = googleSignInModule;

      if (!googleIsConfigured) {
        GoogleSignin.configure({
          webClientId,
          ...(Platform.OS === 'ios' ? { iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID } : {}),
        });
        googleIsConfigured = true;
      }

      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) return;
      if (!isSuccessResponse(response) || !response.data.idToken) {
        throw new Error('Google did not return an ID token. Please try again.');
      }

      // New Google accounts (and owners who never finished setup) go to onboarding.
      const user = await loginWithGoogle(response.data.idToken);
      router.replace(needsOnboarding(user) ? '/onboarding' : '/');
    } catch (error) {
      const message = String(error?.message || '');
      onError?.(/native module|RNGoogleSignin|TurboModule/i.test(message)
        ? 'Google sign-in needs the rebuilt development app. It is not available in Expo Go.'
        : message || 'Google sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppButton
      title={busy ? 'Signing in with Google…' : label}
      onPress={signIn}
      loading={busy}
      disabled={busy}
      variant="secondary"
      leftIcon={<Text style={{ color: '#4285F4', fontSize: 18, fontWeight: '800' }}>G</Text>}
    />
  );
}
