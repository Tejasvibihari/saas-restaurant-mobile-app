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
    const err = new Error(typeof data?.message === 'string' ? data.message : `Request failed (${response.status}).`);
    err.status = response.status;
    err.code = data?.code;
    err.data = data;
    throw err;
  }
  if (data?.token && path.includes('/auth/')) await setAuthToken(data.token);
  if (path.endsWith('/auth/logout')) await setAuthToken('');
  return data;
}

const get = (path) => apiRequest(path);
const post = (path, body, options) => apiRequest(path, { method: 'POST', body, ...options });
const patch = (path, body) => apiRequest(path, { method: 'PATCH', body });
const put = (path, body) => apiRequest(path, { method: 'PUT', body });
const del = (path, body) => apiRequest(path, { method: 'DELETE', body });

function withQuery(path, params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // "all" means no filter for list filters; scope=all is a real choice (every branch).
    if (value !== undefined && value !== null && value !== '' && (value !== 'all' || key === 'scope')) {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export const authApi = {
  me: () => get('/api/v1/admin/auth/me'),
  login: (body) => post('/api/v1/admin/auth/login', body, { auth: false }),
  verifyEmail: (body) => post('/api/v1/admin/auth/verify-email', body, { auth: false }),
  resendVerification: (body) => post('/api/v1/admin/auth/resend-verification', body, { auth: false }),
  forgotPassword: (body) => post('/api/v1/admin/auth/forgot-password', body, { auth: false }),
  resetPassword: (body) => post('/api/v1/admin/auth/reset-password', body, { auth: false }),
  staffLogin: (body) => post('/api/v1/admin/auth/staff-login', body, { auth: false }),
  staffForgotPin: (body) => post('/api/v1/admin/auth/staff-forgot-pin', body, { auth: false }),
  staffResetPin: (body) => post('/api/v1/admin/auth/staff-reset-pin', body, { auth: false }),
  changePin: (body) => patch('/api/v1/admin/auth/change-pin', body),
  logout: () => post('/api/v1/admin/auth/logout', {}),
  requestSignupOtp: (body) => post('/api/v1/admin/auth/signup/otp', body, { auth: false }),
  verifySignupOtp: (body) => post('/api/v1/admin/auth/signup/verify', body, { auth: false }),
  completeSignup: (body) => post('/api/v1/admin/auth/signup/complete', body, { auth: false }),
  google: (body) => post('/api/v1/admin/auth/google', body, { auth: false }),
};

export const settingsApi = {
  get: () => get('/api/v1/admin/settings'),
  update: (body) => patch('/api/v1/admin/settings', body),
  reset: () => post('/api/v1/admin/settings/reset', {}),
};

const STAFF = '/api/v1/admin/staff';

export const staffApi = {
  branches: () => get(`${STAFF}/branches`),
  createBranch: (body) => post(`${STAFF}/branches`, body),
  updateBranch: (branchId, body) => patch(`${STAFF}/branches/${branchId}`, body),
  deleteBranch: (branchId) => del(`${STAFF}/branches/${branchId}`),
  updateManager: (branchId, body) => patch(`${STAFF}/branches/${branchId}/manager`, body),
  resetManagerPin: (branchId) => post(`${STAFF}/branches/${branchId}/manager/reset-pin`, {}),
  list: (branchId) => get(`${STAFF}/branches/${branchId}/staff`),
  create: (branchId, body) => post(`${STAFF}/branches/${branchId}/staff`, body),
  update: (staffId, body) => patch(`${STAFF}/${staffId}`, body),
  remove: (staffId) => del(`${STAFF}/${staffId}`),
  bulkDelete: (staffIds) => post(`${STAFF}/bulk-delete`, { staffIds }),
  resetPin: (staffId) => post(`${STAFF}/${staffId}/reset-pin`, {}),
};

export const customersApi = {
  list: (params) => get(withQuery('/api/v1/admin/orders/customers', params)),
};

export const reportsApi = {
  get: (params) => get(withQuery('/api/v1/admin/reports', params)),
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
  applyDiscount: (id, body) => patch(`/api/v1/admin/orders/${id}/discount`, body),
  platformFeatures: () => apiRequest('/api/v1/public/menu/platform-features', { auth: false }),
};

export const tablesApi = {
  getOverview: (branchId) => get(withQuery('/api/v1/admin/tables', { branchId })),
  create: (body) => post('/api/v1/admin/tables', body),
  bulkCreate: (body) => post('/api/v1/admin/tables/bulk-create', body),
  update: (id, body) => patch(`/api/v1/admin/tables/${id}`, body),
  remove: (id) => del(`/api/v1/admin/tables/${id}`),
  bulkDelete: (tableIds) => post('/api/v1/admin/tables/bulk-delete', { tableIds }),
  updateGeofence: (branchId, body) => patch(`/api/v1/admin/tables/branches/${branchId}/geofence`, body),
  updateTheme: (branchId, body) => patch(`/api/v1/admin/tables/branches/${branchId}/theme`, body),
  updateSplash: (branchId, body) => patch(`/api/v1/admin/tables/branches/${branchId}/splash`, body),
  updateOrderSettings: (branchId, body) => patch(`/api/v1/admin/tables/branches/${branchId}/order-settings`, body),
  generateThemeAi: (body) => post('/api/v1/admin/tables/theme/generate-ai', body),
};

export const menuApi = {
  branches: () => get('/api/v1/admin/staff/branches'),
  categories: (branchId) => {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return get(`/api/v1/admin/menu/categories${qs}`);
  },
  createCategory: (body) => post('/api/v1/admin/menu/categories', body),
  updateCategory: (id, body) => patch(`/api/v1/admin/menu/categories/${id}`, body),
  deleteCategory: (id) => del(`/api/v1/admin/menu/categories/${id}`),
  items: (branchId) => {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return get(`/api/v1/admin/menu/items${qs}`);
  },
  createItem: (body) => post('/api/v1/admin/menu/items', body),
  updateItem: (id, body) => patch(`/api/v1/admin/menu/items/${id}`, body),
  deleteItem: (id) => del(`/api/v1/admin/menu/items/${id}`),
  bulkDeleteItems: (itemIds) => post('/api/v1/admin/menu/items/bulk-delete', { itemIds }),
  seedCategories: (branchId) => post('/api/v1/admin/menu/categories/seed', { branchId: branchId || undefined }),
  /** Photo library first; the server searches the web only when nothing local matches. */
  searchImages: (q, { web, local, category } = {}) =>
    get(withQuery('/api/v1/admin/menu/image-search', { q, web: web ? '1' : '', local: local ? '1' : '', category })),
  generateDescription: (body) => post('/api/v1/admin/menu/generate-description', body),
  aiModels: () => get('/api/v1/admin/menu/ai-models'),
  unlockAiModels: (pin) => post('/api/v1/admin/menu/ai-models/unlock', { pin }),
  extractFromFile: (body) => post('/api/v1/admin/menu/extract-from-file', body),
  bulkImport: (body) => post('/api/v1/admin/menu/bulk-import', body),
};

export const notificationsApi = {
  list: () => get('/api/v1/admin/notifications'),
  registerPushToken: (body) => post('/api/v1/admin/notifications/push-token', body),
};

export const supportApi = {
  get: () => get('/api/v1/admin/support'),
  sendMessage: (text) => post('/api/v1/admin/support/messages', { text }),
  markRead: () => patch('/api/v1/admin/support/read', {}),
};

const INVENTORY = '/api/v1/admin/inventory';

export const inventoryApi = {
  overview: (params) => get(withQuery(INVENTORY, params)),
  transactions: (params) => get(withQuery(`${INVENTORY}/transactions`, params)),
  shoppingList: (params) => get(withQuery(`${INVENTORY}/shopping-list`, params)),
  recipeCosts: (params) => get(withQuery(`${INVENTORY}/recipe-costs`, params)),
  linkSuggestions: (params) => get(withQuery(`${INVENTORY}/link-suggestions`, params)),

  createItem: (body) => post(INVENTORY, body),
  bulkCreate: (body) => post(`${INVENTORY}/bulk`, body),
  updateItem: (id, body) => patch(`${INVENTORY}/${id}`, body),
  deleteItem: (id) => del(`${INVENTORY}/${id}`),
  adjust: (id, body) => post(`${INVENTORY}/${id}/adjust`, body),
  bulkRestock: (body) => post(`${INVENTORY}/bulk-restock`, body),
  stockCount: (body) => post(`${INVENTORY}/stock-count`, body),

  getLinks: (id) => get(`${INVENTORY}/${id}/links`),
  setLinks: (id, links) => put(`${INVENTORY}/${id}/links`, { links }),
  applyAutoLinks: (links) => post(`${INVENTORY}/auto-link`, { links }),

  expenses: (params) => get(withQuery(`${INVENTORY}/expenses`, params)),
  createExpense: (body) => post(`${INVENTORY}/expenses`, body),
  settleExpense: (id, body = {}) => patch(`${INVENTORY}/expenses/${id}/settle`, body),
  dashboard: (params) => get(withQuery(`${INVENTORY}/dashboard`, params)),
  staffCashSummary: (params) => get(withQuery(`${INVENTORY}/staff-cash-summary`, params)),
  settleSalary: (body) => post(`${INVENTORY}/expenses/settle-salary`, body),
  undoSalary: (body) => post(`${INVENTORY}/expenses/undo-salary`, body),
  deleteExpense: (id) => del(`${INVENTORY}/expenses/${id}`),
};

export const couponsApi = {
  list: () => get('/api/v1/admin/coupons'),
  create: (body) => post('/api/v1/admin/coupons', body),
  update: (id, body) => patch(`/api/v1/admin/coupons/${id}`, body),
  remove: (id) => del(`/api/v1/admin/coupons/${id}`),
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
