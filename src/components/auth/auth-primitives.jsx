import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

export function AuthShell({ title, subtitle, children }) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, scroll: { flexGrow: 1, justifyContent: 'center', padding: width < 400 ? 18 : 28 }, card: { width: '100%', maxWidth: 470, alignSelf: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 24, padding: width < 400 ? 20 : 28 }, brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 }, brandMark: { width: 44, height: 44, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: colors.accent, fontSize: 22, fontWeight: '800' }, brandName: { color: colors.text, fontSize: 15, fontWeight: '700' }, title: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 }, subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 7, marginBottom: 22 } });
  return <SafeAreaView style={styles.root} edges={['top', 'bottom']}><ScrollView contentContainerStyle={[styles.scroll, keyboardHeight > 0 && { paddingBottom: keyboardHeight + 24 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets><View style={styles.card}><View style={styles.brandRow}><View style={styles.brandMark}><Text style={styles.brandMarkText}>R</Text></View><Text style={styles.brandName}>Restaurant · Admin</Text></View><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text>{children}</View></ScrollView></SafeAreaView>;
}

export function FormField({ label, value, onChangeText, placeholder, keyboardType = 'default', secureTextEntry = false, multiline = false, maxLength, autoCapitalize = 'none', autoComplete, editable = true, textContentType }) {
  const { colors } = useTheme();
  const styles = StyleSheet.create({ wrap: { gap: 7 }, label: { color: colors.text, fontSize: 13, fontWeight: '600' }, input: { minHeight: multiline ? 96 : 46, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surfaceMuted, color: colors.text, paddingHorizontal: 13, paddingVertical: multiline ? 12 : 0, fontSize: 14, textAlignVertical: multiline ? 'top' : 'center', opacity: editable ? 1 : 0.6 } });
  return <View style={styles.wrap}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.textMuted} keyboardType={keyboardType} secureTextEntry={secureTextEntry} multiline={multiline} maxLength={maxLength} autoCapitalize={autoCapitalize} autoComplete={autoComplete} textContentType={textContentType} editable={editable} style={styles.input} /></View>;
}

export function FormMessage({ children, tone = 'error' }) {
  const { colors } = useTheme();
  if (!children) return null;
  const backgroundColor = tone === 'error' ? colors.dangerSoft : colors.accentSoft;
  const color = tone === 'error' ? colors.danger : colors.accent;
  return <Text accessibilityRole={tone === 'error' ? 'alert' : 'text'} style={{ color, backgroundColor, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, marginBottom: spacing.md, fontSize: 12, lineHeight: 18 }}>{children}</Text>;
}

export function AppButton({ title, onPress, loading = false, disabled = false, variant = 'primary', leftIcon = null, style }) {
  const { colors } = useTheme();
  const styles = StyleSheet.create({ button: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: variant === 'primary' ? colors.accent : colors.border, backgroundColor: variant === 'primary' ? colors.accent : variant === 'ghost' ? 'transparent' : colors.surfaceMuted, opacity: disabled || loading ? 0.55 : 1 }, text: { color: variant === 'primary' ? '#FFFFFF' : colors.text, fontSize: 13, fontWeight: '700' }, inner: { flexDirection: 'row', alignItems: 'center', gap: 9 } });
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }} disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.button, style, pressed && !loading && { opacity: 0.75 }]}><View style={styles.inner}>{loading ? <ActivityIndicator size="small" color={variant === 'primary' ? '#FFFFFF' : colors.accent} /> : leftIcon}<Text style={styles.text}>{title}</Text></View></Pressable>;
}

export function ChoiceChip({ label, selected, onPress }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={({ pressed }) => ({ borderWidth: 1, borderColor: selected ? colors.accent : colors.border, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted, opacity: pressed ? 0.75 : 1 })}><Text style={{ color: selected ? colors.accent : colors.text, fontSize: 12, fontWeight: selected ? '700' : '600' }}>{label}</Text></Pressable>;
}

export function AuthLink({ title, onPress }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8}><Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{title}</Text></Pressable>;
}

export function Hairline({ label }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 18 }}><View style={{ height: StyleSheet.hairlineWidth, flex: 1, backgroundColor: colors.border }} /><Text style={{ color: colors.textMuted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</Text><View style={{ height: StyleSheet.hairlineWidth, flex: 1, backgroundColor: colors.border }} /></View>;
}
