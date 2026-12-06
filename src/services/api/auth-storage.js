import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

const TOKEN_KEY = 'rms_admin_token';
let fallbackToken = '';
const secureStore =
  Platform.OS === 'web' ? null : requireOptionalNativeModule('ExpoSecureStore');

export async function getAuthToken() {
  if (Platform.OS === 'web') {
    try { return globalThis.localStorage?.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }
  if (!secureStore?.getValueWithKeyAsync) return fallbackToken;
  try {
    const token = await secureStore.getValueWithKeyAsync(TOKEN_KEY, {});
    fallbackToken = token || fallbackToken;
    return token || fallbackToken;
  } catch {
    return fallbackToken;
  }
}

export async function setAuthToken(token) {
  if (Platform.OS === 'web') {
    try {
      if (token) globalThis.localStorage?.setItem(TOKEN_KEY, token);
      else globalThis.localStorage?.removeItem(TOKEN_KEY);
    } catch { /* Storage may be unavailable in private web contexts. */ }
    return;
  }
  fallbackToken = token || '';
  if (!secureStore) return;
  try {
    if (token && secureStore.setValueWithKeyAsync) {
      await secureStore.setValueWithKeyAsync(token, TOKEN_KEY, {});
    } else if (!token && secureStore.deleteValueWithKeyAsync) {
      await secureStore.deleteValueWithKeyAsync(TOKEN_KEY, {});
    }
  } catch {
    // Keep the current app session usable if the native module is unavailable.
  }
}
