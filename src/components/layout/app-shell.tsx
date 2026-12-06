import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/theme/tokens';

const navigation = [
  { label: 'Overview', path: '/', short: 'OV' },
  { label: 'Orders', path: '/orders', short: 'OR' },
  { label: 'Menu', path: '/menu', short: 'ME' },
  { label: 'Inventory', path: '/inventory', short: 'IN' },
  { label: 'Staff', path: '/staff', short: 'ST' },
  { label: 'Settings', path: '/settings', short: 'SE' },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top }, isWide && styles.wideRoot]}>
      {isWide && (
        <View style={[styles.sidebar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.brand}>
            <View style={styles.brandMark}><Text style={styles.brandMarkText}>T</Text></View>
            <View><Text style={styles.brandName}>Tablewise</Text><Text style={styles.brandCaption}>RESTAURANT OS</Text></View>
          </View>
          <Text style={styles.navCaption}>WORKSPACE</Text>
          <View style={styles.navList}>
            {navigation.map((item) => {
              const active = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
              return (
                <Pressable key={item.path} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => router.push(item.path)} style={[styles.navItem, active && styles.navItemActive]}>
                  <Text style={[styles.navGlyph, active && styles.navTextActive]}>{item.short}</Text>
                  <Text style={[styles.navLabel, active && styles.navTextActive]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.restaurantCard}>
            <Text style={styles.restaurantInitial}>M</Text>
            <View style={styles.restaurantInfo}><Text style={styles.restaurantName}>Morrow & Co.</Text><Text style={styles.restaurantPlan}>Pro workspace</Text></View>
            <Text style={styles.chevron}>⌄</Text>
          </View>
        </View>
      )}
      <View style={styles.mainColumn}>
        {!isWide && <View style={styles.mobileBrand}><View style={styles.brandMark}><Text style={styles.brandMarkText}>T</Text></View><Text style={styles.brandName}>Tablewise</Text><Text style={styles.mobileRestaurant}>Morrow & Co.</Text></View>}
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, isWide ? styles.wideContent : styles.mobileContent]} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {!isWide && <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          {navigation.slice(0, 5).map((item) => {
            const active = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
            return <Pressable key={item.path} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => router.push(item.path)} style={styles.bottomItem}>
              <Text style={[styles.bottomGlyph, active && styles.navTextActive]}>{item.short}</Text><Text numberOfLines={1} style={[styles.bottomLabel, active && styles.navTextActive]}>{item.label}</Text>
            </Pressable>;
          })}
        </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  wideRoot: { flexDirection: 'row' },
  sidebar: { width: 248, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.border, paddingHorizontal: 20, paddingTop: 26 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 42 },
  brandMark: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  brandMarkText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  brandName: { color: colors.text, fontWeight: '800', fontSize: 16, letterSpacing: -0.3 },
  brandCaption: { color: colors.textMuted, fontSize: 9, fontWeight: '700', letterSpacing: 1.2, marginTop: 3 },
  navCaption: { color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 12, paddingLeft: 8 },
  navList: { gap: 5 },
  navItem: { minHeight: 46, paddingHorizontal: 10, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', gap: 12 },
  navItemActive: { backgroundColor: colors.accentSoft },
  navGlyph: { width: 27, textAlign: 'center', color: colors.textMuted, fontSize: 10, fontWeight: '800' },
  navLabel: { color: '#536058', fontWeight: '600', fontSize: 13 },
  navTextActive: { color: colors.accent, fontWeight: '800' },
  restaurantCard: { marginTop: 'auto', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  restaurantInitial: { width: 34, height: 34, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', borderRadius: 12, backgroundColor: '#F6EBDD', color: '#8B6031', fontWeight: '800' },
  restaurantInfo: { flex: 1 }, restaurantName: { color: colors.text, fontWeight: '700', fontSize: 12 }, restaurantPlan: { color: colors.textMuted, fontSize: 11, marginTop: 3 }, chevron: { color: colors.textMuted, fontSize: 18 },
  mainColumn: { flex: 1, minWidth: 0 },
  scroll: { flex: 1 },
  content: { width: '100%', alignSelf: 'center' },
  wideContent: { maxWidth: 1440, paddingHorizontal: 34, paddingTop: 34, paddingBottom: 48 },
  mobileContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24 },
  mobileBrand: { minHeight: 58, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  mobileRestaurant: { marginLeft: 'auto', color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 4, paddingTop: 9, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 2 },
  bottomGlyph: { color: colors.textMuted, fontWeight: '800', fontSize: 10 },
  bottomLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '600' },
});
