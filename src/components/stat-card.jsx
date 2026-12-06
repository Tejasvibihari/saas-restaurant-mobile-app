import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

export function StatCard({ label, value, change, tone = 'green' }) {
  const { colors } = useTheme();
  const styles = StyleSheet.create({ card: { flexGrow: 1, flexBasis: 150, minWidth: 136, padding: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }, label: { color: colors.textMuted, fontSize: 11, fontWeight: '600' }, bottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, marginTop: 12 }, value: { color: colors.text, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 }, change: { color: colors.success, backgroundColor: colors.successSoft, borderRadius: 20, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 4, fontSize: 9, fontWeight: '800' }, amber: { color: colors.warning, backgroundColor: colors.warningSoft }, plain: { color: colors.textMuted, backgroundColor: colors.surfaceMuted } });
  return <View style={styles.card}><Text style={styles.label}>{label}</Text><View style={styles.bottom}><Text style={styles.value}>{value}</Text><Text style={[styles.change, tone === 'amber' && styles.amber, tone === 'plain' && styles.plain]}>{change}</Text></View></View>;
}
