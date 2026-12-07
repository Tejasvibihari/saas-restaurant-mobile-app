import { getAuthToken, setAuthToken } from './auth-storage';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const token = auth ? await getAuthToken() : '';
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Unable to reach the server. Check your connection and try again.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && auth) {
      await setAuthToken('');
      unauthorizedHandler?.();
    }
    throw new Error(typeof data?.message === 'string' ? data.message : `Request failed (${response.status}).`);
  }
  if (data?.token && path.includes('/auth/')) await setAuthToken(data.token);
  if (path.endsWith('/auth/logout')) await setAuthToken('');
  return data;
}

const get = (path) => apiRequest(path);
const post = (path, body, options) => apiRequest(path, { method: 'POST', body, ...options });
const patch = (path, body) => apiRequest(path, { method: 'PATCH', body });

export const authApi = {
  me: () => get('/api/v1/admin/auth/me'),
  login: (body) => post('/api/v1/admin/auth/login', body, { auth: false }),
  staffLogin: (body) => post('/api/v1/admin/auth/staff-login', body, { auth: false }),
  logout: () => post('/api/v1/admin/auth/logout', {}),
  requestSignupOtp: (body) => post('/api/v1/admin/auth/signup/otp', body, { auth: false }),
  verifySignupOtp: (body) => post('/api/v1/admin/auth/signup/verify', body, { auth: false }),
  completeSignup: (body) => post('/api/v1/admin/auth/signup/complete', body, { auth: false }),
  google: (body) => post('/api/v1/admin/auth/google', body, { auth: false }),
};

export const settingsApi = {
  get: () => get('/api/v1/admin/settings'),
};

export const dashboardApi = {
  get: ({ scope, branchId } = {}) => {
    const params = new URLSearchParams();
    if (scope) params.set('scope', scope);
    if (branchId) params.set('branchId', branchId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return get(`/api/v1/admin/dashboard${qs}`);
  },
};

export const ordersApi = {
  list: ({ status = 'active', branchId } = {}) => {
    const params = new URLSearchParams({ status });
    if (branchId) params.set('branchId', branchId);
    return get(`/api/v1/admin/orders?${params.toString()}`);
  },
  posContext: (branchId) => {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return get(`/api/v1/admin/orders/pos-context${qs}`);
  },
  createManual: (body) => post('/api/v1/admin/orders/manual', body),
  updateStatus: (id, body) => patch(`/api/v1/admin/orders/${id}/status`, body),
  verifyPayment: (id, action) => patch(`/api/v1/admin/orders/${id}/verify-payment`, { action }),
  platformFeatures: () => apiRequest('/api/v1/public/menu/platform-features', { auth: false }),
};

export const tablesApi = {
  getOverview: () => get('/api/v1/admin/tables'),
};

export const notificationsApi = {
  list: () => get('/api/v1/admin/notifications'),
  registerPushToken: (body) => post('/api/v1/admin/notifications/push-token', body),
};

export const onboardingApi = {
  getState: () => get('/api/v1/admin/onboarding'),
  saveRestaurant: (body) => patch('/api/v1/admin/onboarding/restaurant', body),
  saveBranch: (body) => patch('/api/v1/admin/onboarding/branch', body),
  saveManager: (body) => patch('/api/v1/admin/onboarding/manager', body),
  saveMenu: (body) => patch('/api/v1/admin/onboarding/menu', body),
  saveTheme: (body) => patch('/api/v1/admin/onboarding/theme', body),
  getPlans: () => get('/api/v1/admin/onboarding/plans'),
  complete: () => post('/api/v1/admin/onboarding/complete', {}),
};
