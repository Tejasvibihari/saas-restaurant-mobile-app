import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

const bottomNavigation = [
  { label: 'Orders', path: '/orders', icon: 'receipt-outline', activeIcon: 'receipt' },
  { label: 'Menu', path: '/menu', icon: 'restaurant-outline', activeIcon: 'restaurant' },
  { label: 'Table', path: '/table', icon: 'grid-outline', activeIcon: 'grid' },
  { label: 'Dashboard', path: '/', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
];

const sidebarNavigation = [
  ...bottomNavigation,
  { label: 'Inventory', path: '/inventory', icon: 'cube-outline', activeIcon: 'cube' },
  { label: 'Staff', path: '/staff', icon: 'people-outline', activeIcon: 'people' },
  { label: 'Settings', path: '/settings', icon: 'settings-outline', activeIcon: 'settings' },
];

export function AppShell({ children }) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 900;
  const compactHeight = height < 520;
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = makeStyles(colors);

  const navItem = (item, bottom = false) => {
    const active = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
    const iconName = active ? item.activeIcon : item.icon;
    const iconColor = active ? colors.accent : colors.textMuted;

    if (bottom) {
      return (
        <Pressable
          key={item.path}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          accessibilityLabel={item.label}
          onPress={() => router.navigate(item.path)}
          style={styles.bottomItem}
        >
          <View style={[styles.bottomIconWrap, active && styles.bottomIconWrapActive]}>
            <Ionicons name={iconName} size={20} color={iconColor} />
          </View>
          <Text numberOfLines={1} style={[styles.bottomLabel, active && styles.navTextActive]}>
            {item.label}
          </Text>
        </Pressable>
      );
    }

    return (
      <Pressable
        key={item.path}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={item.label}
        onPress={() => router.navigate(item.path)}
        style={[styles.navItem, active && styles.navItemActive]}
      >
        <Ionicons name={iconName} size={18} color={iconColor} style={styles.navIcon} />
        <Text numberOfLines={1} style={[styles.navLabel, active && styles.navTextActive]}>
          {item.label}
        </Text>
      </Pressable>
    );
  };

  return <View style={[styles.root, { paddingTop: insets.top }, isWide && styles.wideRoot]}>
    {isWide && <View style={[styles.sidebar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
      <View style={styles.brand}><View style={styles.brandMark}><Text style={styles.brandMarkText}>T</Text></View><View><Text style={styles.brandName}>Tablewise</Text><Text style={styles.brandCaption}>RESTAURANT OS</Text></View></View>
      <Text style={styles.navCaption}>WORKSPACE</Text><View style={styles.navList}>{sidebarNavigation.map((item) => navItem(item))}</View>
      <View style={styles.restaurantCard}><Text style={styles.restaurantInitial}>M</Text><View style={styles.restaurantInfo}><Text style={styles.restaurantName}>Morrow &amp; Co.</Text><Text style={styles.restaurantPlan}>Pro workspace</Text></View><Text style={styles.chevron}>⌄</Text></View>
    </View>}
    <View style={styles.mainColumn}>
      {!isWide && <View style={[styles.mobileBrand, compactHeight && styles.mobileBrandCompact]}><View style={styles.brandMark}><Text style={styles.brandMarkText}>T</Text></View><Text style={styles.brandName}>Tablewise</Text><Text style={styles.mobileRestaurant}>Morrow &amp; Co.</Text></View>}
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, isWide ? styles.wideContent : styles.mobileContent, width >= 620 && !isWide && styles.tabletContent]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {!isWide && <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>{bottomNavigation.map((item) => navItem(item, true))}</View>}
    </View>
  </View>;
}

function makeStyles(colors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background }, wideRoot: { flexDirection: 'row' },
    sidebar: { width: 248, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.border, paddingHorizontal: 20, paddingTop: 26 },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 42 },
    brandMark: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
    brandMarkText: { color: '#FFFFFF', fontWeight: '800', fontSize: 18 }, brandName: { color: colors.text, fontWeight: '800', fontSize: 16, letterSpacing: -0.3 },
    brandCaption: { color: colors.textMuted, fontSize: 9, fontWeight: '700', letterSpacing: 1.2, marginTop: 3 },
    navCaption: { color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 12, paddingLeft: 8 }, navList: { gap: 5 },
    navItem: { minHeight: 46, paddingHorizontal: 10, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', gap: 12 }, navItemActive: { backgroundColor: colors.accentSoft },
    navIcon: { width: 22, textAlign: 'center' }, navLabel: { color: colors.textMuted, fontWeight: '600', fontSize: 13 }, navTextActive: { color: colors.accent, fontWeight: '800' },
    restaurantCard: { marginTop: 'auto', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
    restaurantInitial: { width: 34, height: 34, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', borderRadius: 12, backgroundColor: colors.surfaceMuted, color: colors.text, fontWeight: '800' },
    restaurantInfo: { flex: 1 }, restaurantName: { color: colors.text, fontWeight: '700', fontSize: 12 }, restaurantPlan: { color: colors.textMuted, fontSize: 11, marginTop: 3 }, chevron: { color: colors.textMuted, fontSize: 18 },
    mainColumn: { flex: 1, minWidth: 0 }, scroll: { flex: 1 }, content: { width: '100%', alignSelf: 'center' },
    wideContent: { maxWidth: 1440, paddingHorizontal: 34, paddingTop: 34, paddingBottom: 48 }, mobileContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24 },
    tabletContent: { maxWidth: 1080, paddingHorizontal: 28, paddingTop: 28 },
    mobileBrand: { minHeight: 58, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
    mobileBrandCompact: { minHeight: 48 }, mobileRestaurant: { marginLeft: 'auto', color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    bottomBar: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, paddingTop: 8, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
    bottomItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 2 },
    bottomIconWrap: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999 },
    bottomIconWrapActive: { backgroundColor: colors.accentSoft },
    bottomLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  });
}
