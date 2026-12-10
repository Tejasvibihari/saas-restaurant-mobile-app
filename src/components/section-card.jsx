import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

export function SectionCard({ title, action, onActionPress, children, style }) {
  const { colors } = useTheme();
  const styles = StyleSheet.create({ card: { minWidth: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 18 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16 }, title: { color: colors.text, fontSize: 14, fontWeight: '800' }, action: { color: colors.accent, fontSize: 11, fontWeight: '700' } });
  const actionNode = action ? (
    onActionPress ? (
      <Pressable accessibilityRole="button" onPress={onActionPress}>
        <Text style={styles.action}>{action}</Text>
      </Pressable>
    ) : (
      <Text style={styles.action}>{action}</Text>
    )
  ) : null;
  return <View style={[styles.card, style]}>{title || actionNode ? <View style={styles.header}><Text style={styles.title}>{title}</Text>{actionNode}</View> : null}{children}</View>;
}
