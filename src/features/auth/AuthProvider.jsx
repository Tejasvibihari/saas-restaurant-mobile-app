import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { authApi, setUnauthorizedHandler } from '../../services/api';
import { getAuthToken, setAuthToken } from '../../services/api/auth-storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  const expireSession = useCallback(() => {
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  const refresh = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
    try {
      const data = await authApi.me();
      setUser(data?.user ?? null);
      setStatus(data?.user ? 'authenticated' : 'unauthenticated');
      if (!data?.user) await setAuthToken('');
      return data?.user ?? null;
    } catch {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(expireSession);
    const hydration = setTimeout(() => refresh(), 0);
    return () => {
      clearTimeout(hydration);
      setUnauthorizedHandler(null);
    };
  }, [expireSession, refresh]);

  const acceptSession = useCallback(async (data) => {
    if (data?.token) await setAuthToken(data.token);
    setUser(data?.user ?? null);
    setStatus(data?.user ? 'authenticated' : 'unauthenticated');
    return data?.user ?? null;
  }, []);

  const login = useCallback(async (credentials) => acceptSession(await authApi.login(credentials)), [acceptSession]);
  const verifyLoginEmail = useCallback(async (credentials) => acceptSession(await authApi.verifyEmail(credentials)), [acceptSession]);
  const staffLogin = useCallback(async (credentials) => acceptSession(await authApi.staffLogin(credentials)), [acceptSession]);
  const loginWithGoogle = useCallback(async (idToken) => acceptSession(await authApi.google({ idToken })), [acceptSession]);
  const completeSignup = useCallback(async (credentials) => acceptSession(await authApi.completeSignup(credentials)), [acceptSession]);
  const applyUser = useCallback((next) => {
    setUser(next ?? null);
    setStatus(next ? 'authenticated' : 'unauthenticated');
  }, []);
  const logout = useCallback(async () => {
    try { await authApi.logout(); } catch { /* Always clear the local session. */ }
    // Drop the cached Google session too, otherwise the next "Continue with Google"
    // silently reuses the previous account without showing the account chooser.
    if (Platform.OS !== 'web') {
      try {
        const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
        await GoogleSignin.signOut();
      } catch { /* Not signed in with Google, or the native module is unavailable. */ }
    }
    await setAuthToken('');
    expireSession();
  }, [expireSession]);

  const value = useMemo(() => ({ user, status, login, verifyLoginEmail, staffLogin, loginWithGoogle, completeSignup, applyUser, logout, refresh }), [user, status, login, verifyLoginEmail, staffLogin, loginWithGoogle, completeSignup, applyUser, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function needsOnboarding(user) {
  return Boolean(user?.onboarding) && user.onboarding.isComplete !== true;
}
