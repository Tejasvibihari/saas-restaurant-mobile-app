import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { compareVersions, getAppInfo } from './app-info';
import { fetchUpdateStatus } from './app-update-api';
import { clearCachedForce, getCachedForce, setCachedForce, skipVersion, wasSkipped } from './update-storage';

const RECHECK_MS = 30 * 60 * 1000; // re-check on resume at most every 30 min

/**
 * Checks for a newer store release on launch and when the app returns to the foreground.
 * mode: "none" | "optional" | "force"; `checked` is false until the first check settles.
 */
export function useAppUpdate() {
  const [update, setUpdate] = useState(null);
  const [checked, setChecked] = useState(false);
  const lastCheck = useRef(0);
  const running = useRef(false);

  const check = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    lastCheck.current = Date.now();
    try {
      const result = await fetchUpdateStatus();

      if (!result) {
        // Offline / server error: only a cached force still applies, and only while
        // this install is still below the minimum supported version.
        const cached = await getCachedForce();
        const { version } = getAppInfo();
        if (cached && compareVersions(version, cached.minimumSupportedVersion) < 0) {
          setUpdate(cached);
        } else {
          if (cached) await clearCachedForce();
          setUpdate(null);
        }
        return;
      }

      if (result.status === 'force') {
        await setCachedForce(result);
        setUpdate(result);
        return;
      }

      await clearCachedForce();
      if (result.status === 'optional' && !(await wasSkipped(result.latestVersion))) setUpdate(result);
      else setUpdate(null);
    } finally {
      running.current = false;
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck.current > RECHECK_MS) check();
    });
    return () => sub.remove();
  }, [check]);

  const dismiss = useCallback(async () => {
    if (!update || update.status === 'force') return;
    setUpdate(null);
    await skipVersion(update.latestVersion);
  }, [update]);

  return { update, mode: update?.status ?? 'none', checked, dismiss, recheck: check };
}
