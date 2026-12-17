// Same presets, wizard questions and normalisation as the web admin's Branch Settings page.

export const THEME_PRESETS = [
  { id: 'classic', label: 'Classic Bistro', primaryColor: '#165823', secondaryColor: '#f59e0b', backgroundColor: '#f8fafc', surfaceColor: '#ffffff', textColor: '#0f172a' },
  { id: 'tandoor', label: 'Spicy Tandoor', primaryColor: '#b91c1c', secondaryColor: '#f97316', backgroundColor: '#fff7ed', surfaceColor: '#ffffff', textColor: '#27140d' },
  { id: 'coastal', label: 'Coastal Fresh', primaryColor: '#0f766e', secondaryColor: '#0ea5e9', backgroundColor: '#f0fdfa', surfaceColor: '#ffffff', textColor: '#0f2926' },
  { id: 'cafe', label: 'Cafe Latte', primaryColor: '#78350f', secondaryColor: '#d97706', backgroundColor: '#fefce8', surfaceColor: '#ffffff', textColor: '#291808' },
  { id: 'midnight', label: 'Midnight Lounge', primaryColor: '#8b5cf6', secondaryColor: '#ec4899', backgroundColor: '#0f172a', surfaceColor: '#1e293b', textColor: '#f8fafc' },
];

export const COLOR_FIELDS = [
  { key: 'primaryColor', label: 'Primary' },
  { key: 'secondaryColor', label: 'Accent' },
  { key: 'backgroundColor', label: 'Background' },
  { key: 'surfaceColor', label: 'Card / Surface' },
  { key: 'textColor', label: 'Text' },
];

export const AI_STEPS = [
  { key: 'branchName', title: 'Branch / brand name', question: 'What name should this theme represent?', placeholder: 'e.g. Spice Garden — Boring Road', options: [] },
  { key: 'cuisine', title: 'Cuisine', question: 'What is the primary cuisine of this branch?', placeholder: 'Or type a custom cuisine', options: ['North Indian', 'South Indian', 'Chinese / Pan-Asian', 'Italian', 'Mexican', 'Cafe & Bakery', 'Multi-Cuisine', 'Fast Food'] },
  { key: 'restaurantType', title: 'Restaurant type', question: 'What kind of dining experience does this branch offer?', placeholder: 'Or type a custom format', options: ['Fine Dining', 'Casual Dining', 'QSR / Fast Casual', 'Cafe / Bistro', 'Lounge / Bar', 'Cloud Kitchen / Takeaway'] },
  { key: 'emotion', title: 'Emotion & vibe', question: 'How should customers feel when they scan the QR menu?', placeholder: 'Or describe the mood', options: ['Warm & Cozy', 'Luxury & Royal', 'Fresh & Organic', 'Energetic & Vibrant', 'Bold & Dark', 'Calm & Minimal'] },
  { key: 'foodType', title: 'Food type', question: 'What best describes the menu focus?', placeholder: 'Or enter a custom food focus', options: ['Pure Veg', 'Veg & Non-Veg', 'Grill & Tandoor', 'Vegan / Plant-Based', 'Seafood', 'Desserts & Beverages'] },
  { key: 'themeMode', title: 'Theme brightness', question: 'Should the customer QR menu be light or dark?', placeholder: 'Light Mode or Dark Mode', options: ['Light Mode', 'Dark Mode'] },
  { key: 'description', title: 'Final description', question: 'Any extra details (decor, signature colors, target audience)?', placeholder: 'e.g. Warm brass accents, banana leaf green highlights, easy to read in bright daylight', options: [] },
];

export const PAYMENT_MODES = [
  { id: 'pay_at_desk', title: 'Pay at Desk (order booking only)', desc: 'Customers order from the QR and pay at the counter after dining.' },
  { id: 'manual_upi', title: 'Manual UPI (GPay / PhonePe / Paytm)', desc: 'Creates a UPI payment link with the order amount. The customer uploads a screenshot for staff to confirm.' },
  { id: 'razorpay', title: 'Razorpay Online Checkout (coming soon)', desc: 'Reserved for the upcoming Razorpay integration.' },
];

export const ROLE_OPTIONS = [
  { id: 'owner', label: 'Owner' },
  { id: 'branch_manager', label: 'Branch Manager' },
  { id: 'kitchen', label: 'Cook / Kitchen' },
  { id: 'waiter', label: 'Waiter' },
  { id: 'cashier', label: 'Cashier' },
];

export const NOTIFICATION_EVENTS = [
  { key: 'orderCreatedRoles', title: 'New orders & add-ons', hint: 'When a new QR order or extra dish is placed.' },
  { key: 'orderCancelledRoles', title: 'Order cancelled', hint: 'When an order is cancelled.' },
  { key: 'paymentRoles', title: 'Payment submitted & confirmed', hint: 'Leave Cook / Kitchen off so kitchen staff only see order alerts.' },
];

export const FLOATING_ICONS = [
  { id: 'food', label: 'Food & Dining', icon: 'restaurant-outline' },
  { id: 'cafe', label: 'Cafe & Coffee', icon: 'cafe-outline' },
  { id: 'pizza', label: 'Pizza & Fast Food', icon: 'pizza-outline' },
  { id: 'dessert', label: 'Desserts & Bakery', icon: 'ice-cream-outline' },
  { id: 'drinks', label: 'Drinks & Lounge', icon: 'wine-outline' },
  { id: 'none', label: 'None', icon: 'ban-outline' },
];

export function normalizeTheme(raw) {
  const src = raw ?? THEME_PRESETS[0];
  const color = (key) => (src[key] || THEME_PRESETS[0][key]).toLowerCase();
  return {
    preset: src.preset || 'classic',
    primaryColor: color('primaryColor'),
    secondaryColor: color('secondaryColor'),
    backgroundColor: color('backgroundColor'),
    surfaceColor: color('surfaceColor'),
    textColor: color('textColor'),
  };
}

export function normalizeSplash(raw) {
  const src = raw ?? {};
  return {
    enabled: src.enabled !== false,
    useMainBranchSplash: Boolean(src.useMainBranchSplash),
    header: src.header ?? 'Namaste & Welcome',
    heading: src.heading ?? '',
    logoUrl: src.logoUrl ?? '',
    extraImageUrl: src.extraImageUrl ?? '',
    quote: src.quote ?? 'Good food is the foundation of genuine happiness.',
    description: src.description ?? 'Freshly prepared dishes crafted for your table.',
    footer: src.footer ?? 'Tap below or wait a moment to explore the menu',
    floatingIcon: src.floatingIcon ?? 'food',
    durationSeconds: Number(src.durationSeconds) || 3,
  };
}

function normalizeOrderSettings(raw) {
  const src = raw ?? {};
  const roles = src.notifications ?? {};
  const paymentModes = src.paymentModes?.length ? src.paymentModes : [src.paymentMode || 'pay_at_desk'];
  return {
    orderingEnabled: src.orderingEnabled !== false,
    paymentMode: paymentModes[0],
    paymentModes,
    upiId: src.upiId ?? '',
    upiMerchantName: src.upiMerchantName ?? '',
    merchantPhone: src.merchantPhone ?? '',
    notifications: {
      orderCreatedRoles: roles.orderCreatedRoles ?? ['owner', 'branch_manager', 'kitchen', 'waiter'],
      orderCancelledRoles: roles.orderCancelledRoles ?? ['owner', 'branch_manager', 'kitchen', 'waiter'],
      paymentRoles: roles.paymentRoles ?? ['owner', 'branch_manager', 'cashier', 'waiter'],
    },
  };
}

export function branchDraft(branch) {
  return {
    theme: normalizeTheme(branch.customerTheme),
    splash: normalizeSplash(branch.splashScreen),
    orders: normalizeOrderSettings(branch.orderSettings),
  };
}

export const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
