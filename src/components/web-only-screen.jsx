import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from './page-header';
import { SectionCard } from './section-card';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

const ADMIN_WEB_URL = (
  process.env.EXPO_PUBLIC_ADMIN_URL ||
  process.env.EXPO_ADMIN_URL ||
  'https://admin.eatwana.in'
).replace(/\/$/, '');

export function getAdminWebUrl(path = '/') {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${ADMIN_WEB_URL}${normalized}`;
}

export async function openAdminWeb(path = '/') {
  const url = getAdminWebUrl(path);
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert('Unable to open browser', `Please visit ${url} in your browser.`);
      return;
    }
    await Linking.openURL(url);
  } catch {
    Alert.alert('Unable to open browser', `Please visit ${url} in your browser.`);
  }
}

export function OpenWebButton({ webPath = '/', label = 'Open in Web Admin' }) {
  const { colors } = useTheme();
  const styles = StyleSheet.create({
    btn: {
      minHeight: 46,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 11,
    },
    text: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => openAdminWeb(webPath)}
      style={styles.btn}
    >
      <Ionicons name="open-outline" size={18} color="#FFFFFF" />
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export function WebOnlyScreen({ title, eyebrow, description, webPath }) {
  const { colors } = useTheme();
  const url = getAdminWebUrl(webPath);
  const styles = StyleSheet.create({
    wrap: { gap: 14 },
    badge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
    },
    badgeText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
    copy: { color: colors.text, fontSize: 13, lineHeight: 20 },
    urlBox: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    urlText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  });

  return (
    <View>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <SectionCard title={`${title} on Web Admin`}>
        <View style={styles.wrap}>
          <View style={styles.badge}>
            <Ionicons name="globe-outline" size={14} color={colors.accent} />
            <Text style={styles.badgeText}>Web Admin Portal</Text>
          </View>
          <Text style={styles.copy}>
            Full {title.toLowerCase()} management is available on the web admin dashboard. Tap below to open this section in your browser.
          </Text>
          <View style={styles.urlBox}>
            <Text numberOfLines={1} style={styles.urlText}>{url}</Text>
          </View>
          <OpenWebButton webPath={webPath} label={`Open ${title} on Web`} />
        </View>
      </SectionCard>
    </View>
  );
}
