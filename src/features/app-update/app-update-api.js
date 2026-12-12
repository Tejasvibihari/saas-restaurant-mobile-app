import { getAppInfo } from './app-info';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const APP_KEY = 'admin';

/**
 * Asks the server whether this install is up to date.
 * Returns null on any failure: a failed check must never block the user.
 */
export async function fetchUpdateStatus({ timeoutMs = 8000 } = {}) {
  const { platform, version, build } = getAppInfo();
  if ((platform !== 'android' && platform !== 'ios') || !version || !BASE_URL) return null;

  const params = new URLSearchParams({ platform, version, app: APP_KEY });
  if (build && /^\d+$/.test(String(build))) params.set('build', String(build));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}/api/v1/public/app-version/check?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data.status === 'string' ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
