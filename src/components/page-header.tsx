import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/tokens';

export function PageHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <View style={styles.wrap}>
    <View style={styles.copy}><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text></View>
    <View style={styles.avatar}><Text style={styles.avatarText}>JD</Text></View>
  </View>;
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 26 }, copy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.25, marginBottom: 8 }, title: { color: colors.text, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.9 }, description: { color: colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 6, maxWidth: 560 }, avatar: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#E4EAE5', justifyContent: 'center', alignItems: 'center', marginTop: 2 }, avatarText: { color: '#526057', fontSize: 11, fontWeight: '800' } });
