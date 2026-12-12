import * as SecureStore from 'expo-secure-store';

const SKIP_KEY = 'appUpdate.skipped'; // { version, until }
const FORCE_KEY = 'appUpdate.lastForce'; // last "force" response (trimmed)
const SKIP_HOURS = 24;

async function readJson(key) {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeJson(key, value) {
  try { await SecureStore.setItemAsync(key, JSON.stringify(value)); } catch { /* best effort */ }
}

export async function wasSkipped(version) {
  const saved = await readJson(SKIP_KEY);
  return Boolean(saved) && saved.version === version && Date.now() < saved.until;
}

export const skipVersion = (version) =>
  writeJson(SKIP_KEY, { version, until: Date.now() + SKIP_HOURS * 3600 * 1000 });

export const getCachedForce = () => readJson(FORCE_KEY);

// SecureStore can reject large values, so keep only what the force screen renders.
export const setCachedForce = (result) => writeJson(FORCE_KEY, {
  ...result,
  releases: (result.releases || []).slice(0, 5).map((r) => ({
    version: r.version,
    updateType: r.updateType,
    title: r.title,
    releaseNotes: String(r.releaseNotes || '').slice(0, 600),
  })),
});

export async function clearCachedForce() {
  try { await SecureStore.deleteItemAsync(FORCE_KEY); } catch { /* nothing cached */ }
}
