import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '@/theme/tokens';

export function SectionCard({ title, action, children, style }: { title: string; action?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}><View style={styles.header}><Text style={styles.title}>{title}</Text>{action ? <Text style={styles.action}>{action}</Text> : null}</View>{children}</View>;
}

const styles = StyleSheet.create({ card: { minWidth: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 18 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16 }, title: { color: colors.text, fontSize: 14, fontWeight: '800' }, action: { color: colors.accent, fontSize: 11, fontWeight: '700' } });
