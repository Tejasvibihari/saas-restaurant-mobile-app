import { Alert, Linking } from 'react-native';

const ADMIN_WEB_URL = (
  process.env.EXPO_PUBLIC_ADMIN_URL ||
  process.env.EXPO_ADMIN_URL ||
  'https://admin.eatwana.in'
).replace(/\/$/, '');

export function getAdminWebUrl(path = '/') {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${ADMIN_WEB_URL}${normalized}`;
}

export async function openAdminWeb(path = '/') {
  const url = getAdminWebUrl(path);
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert('Unable to open browser', `Please visit ${url} in your browser.`);
      return;
    }
    await Linking.openURL(url);
  } catch {
    Alert.alert('Unable to open browser', `Please visit ${url} in your browser.`);
  }
}
