export const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      {
        path: '/',
        label: 'Dashboard',
        icon: 'stats-chart-outline',
        activeIcon: 'stats-chart',
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        path: '/take-order',
        label: 'Take Order',
        icon: 'add-circle-outline',
        activeIcon: 'add-circle',
      },
      {
        path: '/orders',
        label: 'Orders',
        icon: 'receipt-outline',
        activeIcon: 'receipt',
      },
      {
        path: '/table-status',
        label: 'Table Status',
        icon: 'table-furniture',
        activeIcon: 'table-furniture',
        iconSet: 'mci',
      },
      {
        path: '/table',
        label: 'Table QRs',
        icon: 'qr-code-outline',
        activeIcon: 'qr-code',
      },
      {
        path: '/menu',
        label: 'Menu',
        icon: 'restaurant-outline',
        activeIcon: 'restaurant',
      },
      {
        path: '/inventory',
        label: 'Inventory',
        icon: 'cube-outline',
        activeIcon: 'cube',
      },
    ],
  },
  {
    label: 'Manage',
    items: [
      {
        path: '/staff',
        label: 'Branches & Staff',
        icon: 'people-outline',
        activeIcon: 'people',
      },
      {
        path: '/customers',
        label: 'Customers',
        icon: 'person-circle-outline',
        activeIcon: 'person-circle',
      },
      {
        path: '/coupons',
        label: 'Coupons',
        icon: 'pricetag-outline',
        activeIcon: 'pricetag',
      },
      {
        path: '/branch-settings',
        label: 'Branch Settings',
        icon: 'color-palette-outline',
        activeIcon: 'color-palette',
      },
      {
        path: '/reports',
        label: 'Reports',
        icon: 'bar-chart-outline',
        activeIcon: 'bar-chart',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        path: '/support',
        label: 'Support',
        icon: 'chatbubble-ellipses-outline',
        activeIcon: 'chatbubble-ellipses',
      },
      {
        path: '/settings',
        label: 'Settings',
        icon: 'settings-outline',
        activeIcon: 'settings',
      },
    ],
  },
];

export const BOTTOM_NAV_ITEMS = [
  { label: 'Orders', path: '/orders', icon: 'receipt-outline', activeIcon: 'receipt' },
  { label: 'Menu', path: '/menu', icon: 'restaurant-outline', activeIcon: 'restaurant' },
  { label: 'Tables', path: '/table-status', icon: 'table-furniture', activeIcon: 'table-furniture', iconSet: 'mci' },
  { label: 'Dashboard', path: '/', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
];

export const WAITER_BOTTOM_NAV_ITEMS = [
  { label: 'Take Order', path: '/take-order', icon: 'add-circle-outline', activeIcon: 'add-circle' },
  { label: 'Orders', path: '/orders', icon: 'receipt-outline', activeIcon: 'receipt' },
  { label: 'Tables', path: '/table-status', icon: 'table-furniture', activeIcon: 'table-furniture', iconSet: 'mci' },
  { label: 'QR Codes', path: '/table', icon: 'qr-code-outline', activeIcon: 'qr-code' },
];

export function getBottomNavItems(user) {
  const isWaiter = user?.userType === 'staff' && user?.role === 'waiter';
  if (isWaiter && canAccessPath(user, '/take-order')) {
    return WAITER_BOTTOM_NAV_ITEMS;
  }
  return BOTTOM_NAV_ITEMS.filter((item) => canAccessPath(user, item.path));
}

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

const ROUTE_PERMISSIONS = {
  '/': null,
  '/take-order': ['orders.create'],
  '/orders': ['orders.view', 'orders.create', 'orders.update_status', 'kitchen.kds'],
  '/table-status': ['tables.manage', 'orders.view', 'orders.create'],
  '/table': ['tables.manage', 'orders.view', 'orders.create'],
  '/menu': ['menu.view', 'menu.availability', 'orders.view', 'orders.create'],
  '/inventory': ['inventory.view', 'inventory.update'],
  '/staff': ['staff.view', 'staff.manage'],
  '/customers': '__manager_or_owner__',
  '/coupons': '__manager_or_owner__',
  '/branch-settings': '__manager_or_owner__',
  '/reports': '__manager_or_owner__',
  '/support': '__manager_or_owner__',
  '/settings': '__owner_only__',
};

export function canAccessPath(user, pathname) {
  if (!user) return false;
  const userType = user.userType || (user.role === 'admin' ? 'admin' : 'staff');
  if (userType === 'admin') return true;

  const matchedKey = Object.keys(ROUTE_PERMISSIONS).find((key) =>
    key === '/' ? pathname === '/' : pathname === key || pathname.startsWith(`${key}/`),
  );

  if (!matchedKey) return true;
  const rule = ROUTE_PERMISSIONS[matchedKey];

  if (rule === null) return true;
  if (rule === '__owner_only__') return false;
  if (rule === '__manager_or_owner__') return userType === 'branch_manager';
  if (userType === 'branch_manager') return true;

  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.includes('*') || rule.some((p) => perms.includes(p));
}
