import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

export function AppModal({ visible, onClose, title, description, children, actions, dismissOnBackdrop = true }) {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const styles = StyleSheet.create({ backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22, backgroundColor: colors.overlay }, card: { width: '100%', maxWidth: 460, maxHeight: Math.max(280, height - 48), backgroundColor: colors.elevated, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: width < 400 ? 18 : 22, flexShrink: 1 }, title: { color: colors.text, fontSize: 18, fontWeight: '800' }, description: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 7 }, body: { marginTop: 16, flexShrink: 1 }, actions: { marginTop: 20, flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 } });
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView behavior="padding" style={styles.backdrop}><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" style={StyleSheet.absoluteFill} onPress={dismissOnBackdrop ? onClose : undefined} /><View accessibilityViewIsModal style={styles.card}><Text style={styles.title}>{title}</Text>{description ? <Text style={styles.description}>{description}</Text> : null}{children ? <View style={styles.body}>{children}</View> : null}{actions ? <View style={styles.actions}>{actions}</View> : null}</View></KeyboardAvoidingView>
  </Modal>;
}

export function DialogButton({ title, onPress, variant = 'primary' }) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const destructive = variant === 'destructive';
  const backgroundColor = primary ? colors.accent : destructive ? colors.danger : colors.surfaceMuted;
  const color = primary || destructive ? '#FFFFFF' : colors.text;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor, opacity: pressed ? 0.78 : 1 })}><Text style={{ color, fontSize: 13, fontWeight: '700' }}>{title}</Text></Pressable>;
}
