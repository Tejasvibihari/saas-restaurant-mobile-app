import * as Application from 'expo-application';
import { Platform } from 'react-native';

// Native values, not app.json/package.json: these are what the installed store build carries.
export function getAppInfo() {
  return {
    platform: Platform.OS,
    version: Application.nativeApplicationVersion,
    build: Application.nativeBuildVersion,
  };
}

/** Numeric compare of "1.2.3" style versions: -1 / 0 / 1. */
export function compareVersions(a = '0', b = '0') {
  const pa = String(a ?? '0').replace(/^v/i, '').split('.').map(Number);
  const pb = String(b ?? '0').replace(/^v/i, '').split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}
