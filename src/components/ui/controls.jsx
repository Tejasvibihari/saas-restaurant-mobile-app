import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

/**
 * Shared, themed building blocks for the operations screens (menu, tables,
 * inventory). They mirror the web admin's Button / input / chip / toggle set.
 */

export function Btn({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  style,
  accessibilityLabel,
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.accent, fg: '#FFFFFF', border: colors.accent },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.textMuted, border: 'transparent' },
    danger: { bg: colors.danger, fg: '#FFFFFF', border: colors.danger },
    soft: { bg: colors.accentSoft, fg: colors.text, border: 'transparent' },
    dangerSoft: { bg: colors.dangerSoft, fg: colors.danger, border: 'transparent' },
  }[variant] || { bg: colors.accent, fg: '#FFFFFF', border: colors.accent };
  const small = size === 'sm';
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          minHeight: small ? 34 : 42,
          paddingHorizontal: small ? 11 : 15,
          borderRadius: radius.sm,
          borderWidth: 1,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: off ? 0.55 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <Ionicons name={icon} size={small ? 14 : 16} color={palette.fg} />
      ) : null}
      {title ? (
        <Text numberOfLines={1} style={{ color: palette.fg, fontSize: small ? 12 : 13, fontWeight: '700' }}>
          {title}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, tone = 'accent', icon, disabled, style }) {
  const { colors } = useTheme();
  const toneColor = tone === 'warning' ? colors.warning : tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.accent;
  const toneSoft = tone === 'warning' ? colors.warningSoft : tone === 'success' ? colors.successSoft : tone === 'danger' ? colors.dangerSoft : colors.accentSoft;
  const toneText = tone === 'accent' ? colors.text : toneColor; // the accent itself can be too dark to read
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: active ? toneColor : colors.border,
          backgroundColor: active ? toneSoft : colors.surface,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={13} color={active ? toneText : colors.textMuted} /> : null}
      <Text style={{ color: active ? toneText : colors.textMuted, fontSize: 12, fontWeight: active ? '700' : '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children, scroll = true, style }) {
  if (!scroll) {
    return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, style]}>{children}</View>;
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[{ gap: 8, paddingVertical: 2 }, style]}>
      {children}
    </ScrollView>
  );
}

export function Field({ label, hint, children, style, right }) {
  const { colors } = useTheme();
  return (
    <View style={[{ gap: 6 }, style]}>
      {label || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {label ? <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flexShrink: 1 }}>{label}</Text> : <View />}
          {right}
        </View>
      ) : null}
      {children}
      {hint ? <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 15 }}>{hint}</Text> : null}
    </View>
  );
}

export function Input({ invalid, multiline, style, small, ...props }) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      multiline={multiline}
      {...props}
      style={[
        {
          minHeight: small ? 36 : 42,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: invalid ? colors.danger : colors.border,
          backgroundColor: colors.surfaceMuted,
          paddingHorizontal: small ? 10 : 12,
          color: colors.text,
          fontSize: small ? 12 : 13,
        },
        multiline ? { minHeight: 78, paddingTop: 10, textAlignVertical: 'top' } : null,
        style,
      ]}
    />
  );
}

/** Pill on/off switch with text, like the web's "On / Off" buttons. */
export function TogglePill({ value, onChange, onLabel = 'On', offLabel = 'Off', tone = 'accent', disabled }) {
  const { colors } = useTheme();
  const toneColor = tone === 'success' ? colors.success : colors.accent;
  const toneSoft = tone === 'success' ? colors.successSoft : colors.accentSoft;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: Boolean(value), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: value ? toneColor : colors.border,
        backgroundColor: value ? toneSoft : colors.surface,
      }}
    >
      <Text style={{ color: value ? toneColor : colors.textMuted, fontSize: 12, fontWeight: '700' }}>
        {value ? onLabel : offLabel}
      </Text>
    </Pressable>
  );
}

export function Checkbox({ checked, onChange, label, disabled }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: Boolean(checked), disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: checked ? colors.accent : colors.textMuted,
          backgroundColor: checked ? colors.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
      </View>
      {label ? <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{label}</Text> : null}
    </Pressable>
  );
}

/** Coloured message strip (info / success / warning / error). */
export function Notice({ tone = 'info', children, onClose, action }) {
  const { colors } = useTheme();
  const map = {
    info: { bg: colors.accentSoft, fg: colors.text, icon: 'information-circle-outline' },
    success: { bg: colors.successSoft, fg: colors.success, icon: 'checkmark-circle-outline' },
    warning: { bg: colors.warningSoft, fg: colors.warning, icon: 'alert-circle-outline' },
    error: { bg: colors.dangerSoft, fg: colors.danger, icon: 'close-circle-outline' },
  };
  const t = map[tone] || map.info;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: t.bg, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10 }}>
      <Ionicons name={t.icon} size={16} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 6 }}>
        {typeof children === 'string' ? (
          <Text style={{ color: tone === 'info' ? colors.text : t.fg, fontSize: 12, fontWeight: '600', lineHeight: 17 }}>{children}</Text>
        ) : (
          children
        )}
        {action}
      </View>
      {onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={10} onPress={onClose}>
          <Ionicons name="close" size={16} color={t.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Badge({ label, tone = 'neutral' }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.surfaceMuted, colors.textMuted],
    accent: [colors.accentSoft, colors.text], // the owner's accent can be too dark to read as text
    success: [colors.successSoft, colors.success],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
  };
  const [bg, fg] = map[tone] || map.neutral;
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: fg, fontSize: 10, fontWeight: '800' }}>{label}</Text>
    </View>
  );
}

/** Bordered sub-section inside a form (web: rounded-2xl card-2 panel). */
export function Panel({ title, subtitle, right, children, style }) {
  const { colors } = useTheme();
  return (
    <View style={[{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 14, gap: 12 }, style]}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            {title ? <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{title}</Text> : null}
            {subtitle ? <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 15 }}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/**
 * Single-choice picker that opens a list (the mobile stand-in for <select>).
 * options: [{ value, label, description? }]
 */
export function SelectField({ value, options, onChange, placeholder = 'Select…', title, small, disabled }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title || placeholder}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          minHeight: small ? 36 : 42,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceMuted,
          paddingHorizontal: small ? 10 : 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <Text numberOfLines={1} style={{ flex: 1, color: selected ? colors.text : colors.textMuted, fontSize: small ? 12 : 13 }}>
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={15} color={colors.textMuted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 22 }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: colors.elevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, maxHeight: '75%', paddingVertical: 8 }}>
            {title ? <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800', paddingHorizontal: 18, paddingVertical: 10 }}>{title}</Text> : null}
            <ScrollView keyboardShouldPersistTaps="handled">
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <Pressable
                    key={String(opt.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingHorizontal: 18,
                      paddingVertical: 12,
                      backgroundColor: active ? colors.accentSoft : pressed ? colors.surfaceMuted : 'transparent',
                    })}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: active ? colors.accent : colors.text, fontSize: 13, fontWeight: active ? '700' : '600' }}>{opt.label}</Text>
                      {opt.description ? <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{opt.description}</Text> : null}
                    </View>
                    {active ? <Ionicons name="checkmark" size={16} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

/**
 * Full-screen form sheet for big editors (dish form, menu import, stock item).
 * Header with title + close, scrolling body, sticky footer.
 */
export function FormSheet({ visible, onClose, title, subtitle, children, footer, dismissible = true }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const close = () => {
    if (dismissible) onClose?.();
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="fullScreen" statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ paddingTop: insets.top + 10, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{title}</Text>
            {subtitle ? <Text numberOfLines={2} style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{subtitle}</Text> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={10}
            disabled={!dismissible}
            onPress={close}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted, opacity: dismissible ? 1 : 0.5 }}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SectionTitle({ children, right }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' }}>{children}</Text>
      {right}
    </View>
  );
}

export const styleHelpers = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
});
