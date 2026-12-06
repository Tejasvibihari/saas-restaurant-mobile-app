import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export function Spinner({ size = 'small', label, color }) {
  const { colors } = useTheme();
  return <View style={styles.inline}><ActivityIndicator size={size} color={color || colors.accent} />{label ? <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text> : null}</View>;
}

export function LoadingOverlay({ visible, label = 'Please wait…' }) {
  const { colors } = useTheme();
  return <Modal visible={visible} transparent animationType="fade" statusBarTranslucent><View style={[styles.backdrop, { backgroundColor: colors.overlay }]}><View style={[styles.panel, { backgroundColor: colors.elevated, borderColor: colors.border }]}><Spinner size="large" label={label} /></View></View></Modal>;
}

const styles = StyleSheet.create({ inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8 }, label: { fontSize: 13, fontWeight: '600' }, backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }, panel: { minWidth: 180, borderWidth: 1, borderRadius: 18, padding: 20 } });
