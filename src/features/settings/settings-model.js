// Field list, limits and dirty-tracking for the owner's settings (same data as the web Settings page).

const DEFAULTS = {
  appearance: {
    theme: 'dark',
    cuisineTheme: 'custom',
    primaryColor: '#165823',
    waveEnabled: true,
    waveOpacity: 0.6,
    waveMode: 'random',
    waveColor: '#165823',
    waveGradient: { colors: ['#8ab4ff', '#a78bfa'], angle: 135 },
    sidebarCollapsed: false,
    compactMode: false,
    squareLogoUrl: '',
    horizontalLogoUrl: '',
    iconLogoUrl: '',
    faviconUrl: '',
  },
  general: { defaultTimezone: 'Asia/Kolkata', defaultLanguage: 'en', defaultCurrency: 'INR', dateFormat: 'DD/MM/YYYY', timeFormat: '12h' },
  restaurant: { name: '', cuisine: '', city: '', country: '' },
  notifications: {
    emailEnabled: true,
    whatsappEnabled: false,
    pushEnabled: true,
    soundEnabled: true,
    customerAlertsEnabled: true,
    whatsapp: { phoneNumberId: '', businessAccountId: '', accessToken: '', recipientPhone: '' },
    events: { newOrder: true, orderCancelled: true, lowInventory: true, dailySummary: true, staffAlert: true, securityAlert: true },
  },
  operations: {
    autoAcceptOrders: false,
    defaultTaxRate: 5,
    taxInclusivePricing: false,
    serviceChargePercent: 0,
    deliveryCharge: 0,
    freeDeliveryThreshold: 0,
    defaultPrepTimeMinutes: 15,
    allowTableReservations: true,
  },
  security: { twoFactorEnabled: false, sessionTimeoutMinutes: 60, loginAlerts: true },
  billing: { businessTaxId: '', invoicePrefix: 'INV', receiptFooter: 'Thank you for dining with us!', receiptNameDisplay: 'both' },
};

/** path -> [min, max, whole number only] */
const NUMBER_RULES = {
  'appearance.waveOpacity': [0.1, 1],
  'appearance.waveGradient.angle': [0, 360],
  'operations.defaultTaxRate': [0, 100],
  'operations.serviceChargePercent': [0, 50],
  'operations.deliveryCharge': [0, 5000],
  'operations.freeDeliveryThreshold': [0, 50000],
  'operations.defaultPrepTimeMinutes': [1, 240, true],
  'security.sessionTimeoutMinutes': [5, 1440, true],
};

function leafPaths(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' && !Array.isArray(value) ? leafPaths(value, path) : [path];
  });
}

const PATHS = leafPaths(DEFAULTS);

const getIn = (obj, path) => path.split('.').reduce((cur, key) => cur?.[key], obj);

/** Flat { 'section.field': value } draft. Numbers are kept as text while they are being typed. */
export function toDraft(data) {
  const source = { ...(data?.settings ?? {}), restaurant: data?.restaurant ?? {} };
  return Object.fromEntries(
    PATHS.map((path) => {
      const value = getIn(source, path) ?? getIn(DEFAULTS, path);
      return [path, NUMBER_RULES[path] ? String(value) : value];
    }),
  );
}

function isEqual(path, a, b) {
  if (NUMBER_RULES[path]) return a !== '' && b !== '' && Number(a) === Number(b);
  return Array.isArray(a) ? JSON.stringify(a) === JSON.stringify(b) : a === b;
}

export function changedPaths(saved, draft) {
  return PATHS.filter((path) => !isEqual(path, saved[path], draft[path]));
}

export function validate(draft, paths) {
  const errors = {};
  for (const path of paths) {
    const rule = NUMBER_RULES[path];
    if (!rule) continue;
    const [min, max, whole] = rule;
    const n = Number(draft[path]);
    if (draft[path] === '' || Number.isNaN(n) || n < min || n > max || (whole && !Number.isInteger(n))) {
      errors[path] = `Enter a ${whole ? 'whole ' : ''}number from ${min} to ${max}.`;
    }
  }
  return errors;
}

/** Nested PATCH body containing only the changed fields. */
export function toPatch(draft, paths) {
  const patch = {};
  for (const path of paths) {
    const keys = path.split('.');
    const last = keys.pop();
    let cur = patch;
    for (const key of keys) {
      cur[key] = cur[key] ?? {};
      cur = cur[key];
    }
    cur[last] = NUMBER_RULES[path] ? Number(draft[path]) : draft[path];
  }
  return patch;
}
