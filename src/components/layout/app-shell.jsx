import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_GROUPS, canAccessPath, getBottomNavItems } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthProvider';
import { ConfirmationModal } from '../ui/FeedbackDialogs';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { notificationsApi, settingsApi } from '../../services/api';
import {
  notifyOrderUpdates,
  setNotificationSoundEnabled,
  setupOrderNotifications,
  showLocalOrderNotification,
} from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
const FloatingBarContext = createContext(null);
const UnsavedGuardContext = createContext(null);

export function useFloatingBar(renderBar) {
  const setFloatingBar = useContext(FloatingBarContext);
  useEffect(() => {
    if (!setFloatingBar) return undefined;
    setFloatingBar(() => renderBar);
    return () => setFloatingBar(null);
  }, [setFloatingBar, renderBar]);
}

/**
 * While `what` is a non-empty string (e.g. "settings"), leaving the screen through
 * the menu, bottom bar or Android back button asks for confirmation first.
 */
export function useUnsavedGuard(what) {
  const setGuard = useContext(UnsavedGuardContext);
  useEffect(() => {
    if (!setGuard || !what) return undefined;
    setGuard(what);
    return () => setGuard('');
  }, [setGuard, what]);
}

function resolveAssetUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const val = raw.trim();
  if (val.startsWith('/uploads/') && BASE_URL) return `${BASE_URL}${val}`;
  return val;
}

export function AppShell({ children }) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 900;
  const compactHeight = height < 520;
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { colors, isDark, toggleTheme, appearance, applyAppearance } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [restaurantTitle, setRestaurantTitle] = useState('');
  const [floatingBar, setFloatingBar] = useState(null);
  const [unsavedGuard, setUnsavedGuard] = useState('');
  const [pendingLeave, setPendingLeave] = useState(null); // { path } or { back: true }
  const [notifPrefs, setNotifPrefs] = useState({ pushEnabled: true, soundEnabled: true });

  const syncSettings = useCallback(() => {
    if (!user) return undefined;
    let cancelled = false;
    settingsApi
      .get()
      .then((data) => {
        if (cancelled) return;
        if (data?.settings?.appearance) {
          applyAppearance(data.settings.appearance);
        }
        if (data?.restaurant?.name) {
          setRestaurantTitle(data.restaurant.name);
        }
        const n = data?.settings?.notifications ?? {};
        const p = data?.platformChannels ?? {};
        const pushEnabled = n.pushEnabled !== false && p.pushEnabled !== false;
        const soundEnabled = n.soundEnabled !== false && p.soundEnabled !== false;
        setNotificationSoundEnabled(soundEnabled);
        setNotifPrefs({ pushEnabled, soundEnabled });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, applyAppearance]);

  // Hydrate saved primaryColor, theme, and brand icon from /api/v1/admin/settings (same as web AdminLayout).
  useEffect(() => syncSettings(), [syncSettings]);

  // Re-sync appearance when returning to the app from background / web browser.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncSettings();
    });
    return () => sub.remove();
  }, [syncSettings]);

  // Register Android push notifications & poll for new orders to notify and auto-refresh.
  const seenNotificationIds = useRef(new Set());
  const seededNotifications = useRef(false);

  const canReceiveOrderUpdates = useMemo(() => {
    if (!user) return false;
    if (canAccessPath(user, '/orders')) return true;
    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    return perms.includes('*') || perms.includes('billing.collect');
  }, [user]);

  useEffect(() => {
    if (!user || !canReceiveOrderUpdates) return undefined;
    let cancelled = false;
    let cleanupNotifications = () => {};

    if (notifPrefs.pushEnabled) {
      setupOrderNotifications(router).then((cleanup) => {
        if (cancelled) cleanup?.();
        else cleanupNotifications = cleanup;
      });
    }

    const pollNotifications = async () => {
      try {
        const res = await notificationsApi.list();
        const list = Array.isArray(res?.notifications) ? res.notifications : [];
        if (!seededNotifications.current) {
          list.forEach((n) => seenNotificationIds.current.add(n.id));
          seededNotifications.current = true;
          return;
        }
        const fresh = list.filter((n) => !seenNotificationIds.current.has(n.id));
        if (fresh.length > 0) {
          fresh.forEach((n) => seenNotificationIds.current.add(n.id));
          notifyOrderUpdates();
          if (notifPrefs.pushEnabled) {
            for (const n of fresh) {
              if (
                n.eventType === 'order_created' ||
                n.eventType === 'order_updated' ||
                n.eventType === 'order_cancelled' ||
                n.eventType === 'payment_submitted' ||
                n.eventType === 'support_reply'
              ) {
                showLocalOrderNotification(n, { soundEnabled: notifPrefs.soundEnabled });
              }
            }
          }
        }
      } catch {
        // Ignore transient network errors during background polling.
      }
    };

    pollNotifications();
    const timer = setInterval(pollNotifications, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      cleanupNotifications?.();
    };
  }, [user, canReceiveOrderUpdates, router, notifPrefs.pushEnabled, notifPrefs.soundEnabled]);

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => canAccessPath(user, item.path)),
      })).filter((group) => group.items.length > 0),
    [user],
  );

  const bottomNavItems = useMemo(() => getBottomNavItems(user), [user]);
  const canTakeOrder = useMemo(() => canAccessPath(user, '/take-order'), [user]);

  const brandIconUrl = resolveAssetUrl(
    appearance?.iconLogoUrl || appearance?.squareLogoUrl || appearance?.logoUrl || '',
  );

  const roleDisplay =
    user?.userType === 'branch_manager'
      ? 'Branch Manager'
      : user?.userType === 'staff'
        ? (user.role || 'Staff').replace(/_/g, ' ')
        : 'Owner';

  const displayName = user?.name || user?.email || user?.phone || 'Restaurant Admin';
  const restaurantName = restaurantTitle || user?.restaurant?.name || user?.restaurantName || 'RestroAdmin';
  const initial = (displayName[0] || 'R').toUpperCase();
  const styles = makeStyles(colors);

  const navigateTo = (path) => {
    setDrawerOpen(false);
    if (unsavedGuard && path !== pathname) {
      // iOS can't present a dialog while the drawer is still closing.
      setTimeout(() => setPendingLeave({ path }), drawerOpen ? 350 : 0);
      return;
    }
    router.navigate(path);
  };

  useEffect(() => {
    if (!unsavedGuard) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPendingLeave({ back: true });
      return true;
    });
    return () => sub.remove();
  }, [unsavedGuard]);

  const confirmLeave = () => {
    const target = pendingLeave;
    setPendingLeave(null);
    setUnsavedGuard('');
    if (target?.path) router.navigate(target.path);
    else if (router.canGoBack()) router.back();
    else router.navigate('/');
  };

  const renderNavItem = (item, { bottom = false, isCollapsed = false } = {}) => {
    const active = item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`);
    const iconName = active ? item.activeIcon : item.icon;
    const iconColor = active ? colors.accent : colors.textMuted;
    const IconComponent = item.iconSet === 'mci' ? MaterialCommunityIcons : Ionicons;

    if (bottom) {
      return (
        <Pressable
          key={item.path}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          accessibilityLabel={item.label}
          onPress={() => navigateTo(item.path)}
          style={styles.bottomItem}
        >
          <View style={[styles.bottomIconWrap, active && styles.bottomIconWrapActive]}>
            <IconComponent name={iconName} size={20} color={iconColor} />
          </View>
          <Text numberOfLines={1} style={[styles.bottomLabel, active && styles.navTextActive]}>
            {item.label}
          </Text>
        </Pressable>
      );
    }

    return (
      <View key={item.path} style={styles.sidebarItemWrap}>
        {active && <View style={styles.activeRail} />}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          accessibilityLabel={item.label}
          onPress={() => navigateTo(item.path)}
          style={[styles.navItem, active && styles.navItemActive, isCollapsed && styles.navItemCollapsed]}
        >
          <IconComponent name={iconName} size={19} color={iconColor} style={styles.navIcon} />
          {!isCollapsed && (
            <Text numberOfLines={1} style={[styles.navLabel, active && styles.navTextActive]}>
              {item.label}
            </Text>
          )}
        </Pressable>
      </View>
    );
  };

  const renderSidebarBody = ({ mobile = false, isCollapsed = false } = {}) => (
    <View style={[styles.sidebarInner, { paddingTop: mobile ? Math.max(insets.top, 14) : 22, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.brandRow, isCollapsed && styles.brandRowCollapsed]}>
        {brandIconUrl ? (
          <Image source={{ uri: brandIconUrl }} style={styles.brandImage} />
        ) : (
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>{(restaurantName[0] || 'R').toUpperCase()}</Text>
          </View>
        )}
        {!isCollapsed && (
          <View style={styles.brandTextWrap}>
            <Text numberOfLines={1} style={styles.brandName}>{restaurantName}</Text>
            <Text numberOfLines={1} style={styles.brandCaption}>RESTAURANT ADMIN</Text>
          </View>
        )}
        {mobile ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            onPress={() => setDrawerOpen(false)}
            style={styles.iconBtn}
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onPress={() => setCollapsed((c) => !c)}
            style={styles.iconBtn}
          >
            <Ionicons name={isCollapsed ? 'chevron-forward' : 'chevron-back'} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <ScrollView style={styles.sidebarScroll} contentContainerStyle={styles.sidebarScrollContent} showsVerticalScrollIndicator={false}>
        {visibleGroups.map((group, groupIndex) => (
          <View key={group.label} style={groupIndex > 0 ? styles.navGroupSpaced : undefined}>
            {!isCollapsed ? (
              <Text style={styles.navCaption}>{group.label.toUpperCase()}</Text>
            ) : (
              groupIndex > 0 && <View style={styles.navDivider} />
            )}
            <View style={styles.navList}>
              {group.items.map((item) => renderNavItem(item, { isCollapsed }))}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.userFooter}>
        <View style={[styles.restaurantCard, isCollapsed && styles.restaurantCardCollapsed]}>
          {user?.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.restaurantInitial}>{initial}</Text>
          )}
          {!isCollapsed && (
            <View style={styles.restaurantInfo}>
              <Text numberOfLines={1} style={styles.restaurantName}>{displayName}</Text>
              <Text numberOfLines={1} style={styles.restaurantPlan}>{roleDisplay}</Text>
            </View>
          )}
          {!isCollapsed && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              onPress={logout}
              style={styles.logoutBtn}
            >
              <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {insets.top > 0 && <View style={{ height: insets.top, backgroundColor: colors.accent }} />}
      <View style={[{ flex: 1 }, isWide && styles.wideRoot]}>
      {isWide && (
        <View style={[styles.sidebar, collapsed ? styles.sidebarCollapsed : styles.sidebarExpanded]}>
          {renderSidebarBody({ isCollapsed: collapsed })}
        </View>
      )}

      <View style={styles.mainColumn}>
        {!isWide && (
          <View style={[styles.mobileBrand, compactHeight && styles.mobileBrandCompact]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
              onPress={() => setDrawerOpen(true)}
              style={styles.menuBtn}
            >
              <Ionicons name="menu-outline" size={22} color={colors.text} />
            </Pressable>

            {brandIconUrl ? (
              <Image source={{ uri: brandIconUrl }} style={styles.mobileBrandImg} />
            ) : (
              <View style={styles.mobileBrandMark}>
                <Text style={styles.mobileBrandMarkText}>{(restaurantName[0] || 'R').toUpperCase()}</Text>
              </View>
            )}
            <Text numberOfLines={1} style={styles.mobileBrandName}>{restaurantName}</Text>

            <View style={styles.mobileTopActions}>
              {canTakeOrder && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take Order"
                  onPress={() => navigateTo('/take-order')}
                  style={styles.takeOrderTopBtn}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text style={styles.takeOrderTopText}>Order</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                onPress={toggleTheme}
                style={styles.iconBtn}
              >
                <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={19} color={colors.textMuted} />
              </Pressable>
              <View style={styles.mobileAvatar}>
                <Text style={styles.mobileAvatarText}>{initial}</Text>
              </View>
            </View>
          </View>
        )}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            isWide ? styles.wideContent : styles.mobileContent,
            width >= 620 && !isWide && styles.tabletContent,
            keyboardHeight > 0 && { paddingBottom: keyboardHeight + 24 },
            floatingBar && keyboardHeight === 0 && { paddingBottom: 88 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <FloatingBarContext.Provider value={setFloatingBar}>
            <UnsavedGuardContext.Provider value={setUnsavedGuard}>
              {children}
            </UnsavedGuardContext.Provider>
          </FloatingBarContext.Provider>
        </ScrollView>

        {floatingBar && keyboardHeight === 0 ? (
          <View style={styles.floatingWrap}>{floatingBar()}</View>
        ) : null}

        {!isWide && keyboardHeight === 0 && (
          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
            {bottomNavItems.map((item) => renderNavItem(item, { bottom: true }))}
          </View>
        )}
      </View>

      <ConfirmationModal
        visible={Boolean(pendingLeave)}
        title="Leave without saving?"
        message={`Your ${unsavedGuard || 'recent'} changes haven't been saved and will be lost.`}
        confirmLabel="Leave"
        cancelLabel="Stay"
        destructive
        onCancel={() => setPendingLeave(null)}
        onConfirm={confirmLeave}
      />

      {!isWide && (
        <Modal
          visible={drawerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setDrawerOpen(false)}
        >
          <View style={styles.drawerOverlay}>
            <View style={styles.drawerPanel}>
              {renderSidebarBody({ mobile: true })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close navigation menu"
              style={styles.drawerBackdrop}
              onPress={() => setDrawerOpen(false)}
            />
          </View>
        </Modal>
      )}
      </View>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    wideRoot: { flexDirection: 'row' },
    sidebar: {
      backgroundColor: colors.surface,
      borderRightWidth: 1,
      borderRightColor: colors.border,
    },
    sidebarExpanded: { width: 264 },
    sidebarCollapsed: { width: 74 },
    sidebarInner: { flex: 1, paddingHorizontal: 14 },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingBottom: 16,
      marginBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    brandRowCollapsed: { justifyContent: 'center' },
    brandMark: {
      width: 36,
      height: 36,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    brandImage: { width: 36, height: 36, borderRadius: 11 },
    brandMarkText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
    brandTextWrap: { flex: 1, minWidth: 0 },
    brandName: { color: colors.text, fontWeight: '800', fontSize: 15, letterSpacing: -0.2 },
    brandCaption: { color: colors.textMuted, fontSize: 9, fontWeight: '700', letterSpacing: 1.1, marginTop: 2 },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    sidebarScroll: { flex: 1 },
    sidebarScrollContent: { paddingBottom: 16 },
    navGroupSpaced: { marginTop: 16 },
    navCaption: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 1.1,
      marginBottom: 6,
      paddingHorizontal: 10,
    },
    navDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
    navList: { gap: 3 },
    sidebarItemWrap: { position: 'relative', justifyContent: 'center' },
    activeRail: {
      position: 'absolute',
      left: -14,
      width: 3,
      height: 22,
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
      backgroundColor: colors.accent,
    },
    navItem: {
      minHeight: 42,
      paddingHorizontal: 12,
      borderRadius: radius.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    navItemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
    navItemActive: { backgroundColor: colors.accentSoft },
    navIcon: { width: 20, textAlign: 'center' },
    navLabel: { color: colors.textMuted, fontWeight: '600', fontSize: 13, flex: 1 },
    navTextActive: { color: colors.accent, fontWeight: '800' },
    userFooter: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 14,
    },
    restaurantCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    restaurantCardCollapsed: { justifyContent: 'center' },
    restaurantInitial: {
      width: 34,
      height: 34,
      overflow: 'hidden',
      textAlign: 'center',
      textAlignVertical: 'center',
      lineHeight: 34,
      borderRadius: 11,
      backgroundColor: colors.accentSoft,
      color: colors.accent,
      fontWeight: '800',
    },
    avatarImage: { width: 34, height: 34, borderRadius: 11 },
    restaurantInfo: { flex: 1, minWidth: 0 },
    restaurantName: { color: colors.text, fontWeight: '700', fontSize: 12 },
    restaurantPlan: { color: colors.textMuted, fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
    logoutBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.dangerSoft,
    },
    mainColumn: { flex: 1, minWidth: 0 },
    scroll: { flex: 1 },
    content: { width: '100%', alignSelf: 'center' },
    wideContent: { maxWidth: 1440, paddingHorizontal: 34, paddingTop: 28, paddingBottom: 48 },
    mobileContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
    tabletContent: { maxWidth: 1080, paddingHorizontal: 28, paddingTop: 24 },
    mobileBrand: {
      minHeight: 56,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
    },
    mobileBrandCompact: { minHeight: 48 },
    menuBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    mobileBrandMark: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    mobileBrandImg: { width: 30, height: 30, borderRadius: 9 },
    mobileBrandMarkText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    mobileBrandName: { color: colors.text, fontWeight: '800', fontSize: 15, flex: 1, minWidth: 0 },
    mobileTopActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    takeOrderTopBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.accent,
    },
    takeOrderTopText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    mobileAvatar: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    mobileAvatarText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
    bottomBar: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingHorizontal: 8,
      paddingTop: 8,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    bottomItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 2 },
    bottomIconWrap: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999 },
    bottomIconWrapActive: { backgroundColor: colors.accentSoft },
    bottomLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    floatingWrap: {
      paddingHorizontal: 14,
      paddingTop: 8,
      paddingBottom: 8,
      backgroundColor: 'transparent',
    },
    drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: colors.overlay },
    drawerPanel: {
      width: 280,
      maxWidth: '82%',
      backgroundColor: colors.surface,
      borderRightWidth: 1,
      borderRightColor: colors.border,
      height: '100%',
    },
    drawerBackdrop: { flex: 1 },
  });
}
