import { Linking, Platform } from 'react-native';

// Fallbacks for when the Super Admin didn't save a store link on the release.
const ANDROID_PACKAGE = 'com.roottechnology.billsettle';
const IOS_APP_ID = process.env.EXPO_PUBLIC_IOS_APP_STORE_ID || '';

export async function openStore(storeUrl) {
  const candidates = Platform.select({
    android: [
      storeUrl,
      `market://details?id=${ANDROID_PACKAGE}`,
      `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
    ],
    ios: [
      storeUrl,
      IOS_APP_ID && `itms-apps://apps.apple.com/app/id${IOS_APP_ID}`,
      IOS_APP_ID && `https://apps.apple.com/app/id${IOS_APP_ID}`,
    ],
    default: [storeUrl],
  });

  for (const url of candidates.filter(Boolean)) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // try the next link
    }
  }
  return false;
}

export function releaseNoteLines(update, limit) {
  return (update?.releases || [])
    .flatMap((r) => String(r.releaseNotes || '').split('\n'))
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, limit);
}
