import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { categoryEmoji } from '../inventory-config';

/** Web StatusBadge variants → mobile Badge tones. */
export const toneOf = (variant) => (variant === 'error' ? 'danger' : variant || 'neutral');

/** Tinted tile with the category emoji — the visual "face" of a stock item. */
export function ItemAvatar({ category, size = 'md' }) {
  const { colors } = useTheme();
  const s = size === 'sm' ? 36 : 44;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: s, height: s, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: size === 'sm' ? 16 : 20 }}>{categoryEmoji(category)}</Text>
    </View>
  );
}

/**
 * Big, thumb-friendly quantity input: [ − ] [ 12 ] [ + ] plus quick-add chips.
 */
export function QuantityStepper({ value, onChange, unit, step = 1, quickValues = [1, 5, 10], min = 0, autoFocus = false, editable = true }) {
  const { colors } = useTheme();
  const num = Number(value) || 0;
  const set = (n) => onChange(String(Math.max(min, Math.round(n * 1000) / 1000)));
  const sq = { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Decrease" disabled={!editable} onPress={() => set(num - step)} style={({ pressed }) => [sq, { opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name="remove" size={20} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <TextInput
            value={value}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            autoFocus={autoFocus}
            editable={editable}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={{ height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center', paddingRight: unit ? 44 : 12, paddingLeft: unit ? 44 : 12 }}
          />
          {unit ? (
            <Text pointerEvents="none" style={{ position: 'absolute', right: 14, color: colors.textMuted, fontSize: 13, fontWeight: '600' }}>
              {unit}
            </Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Increase" disabled={!editable} onPress={() => set(num + step)} style={({ pressed }) => [sq, { opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
      {quickValues.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quickValues.map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              accessibilityLabel={`Add ${q}`}
              onPress={() => set(num + q)}
              style={{ height: 34, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, paddingHorizontal: 14, justifyContent: 'center' }}
            >
              <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '700' }}>+{q}</Text>
            </Pressable>
          ))}
          {num > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => onChange('')} style={{ height: 34, paddingHorizontal: 10, justifyContent: 'center' }}>
              <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600' }}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Horizontal bar showing stock vs. its comfortable level. */
export function StockBar({ item }) {
  const { colors } = useTheme();
  const target = Math.max(Number(item.parLevel) || 0, (Number(item.minStock) || 0) * 2, Number(item.currentStock) || 0, 1);
  const pct = Math.min(100, Math.round(((Number(item.currentStock) || 0) / target) * 100));
  const minPct = Math.min(100, Math.round(((Number(item.minStock) || 0) / target) * 100));
  const tone = item.isOutOfStock ? colors.danger : item.isLowStock ? colors.warning : colors.success;
  return (
    <View style={{ height: 8, width: '100%', borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceMuted }}>
      <View style={{ height: '100%', width: `${pct}%`, borderRadius: 4, backgroundColor: tone }} />
      {minPct > 0 && minPct < 100 ? (
        <View style={{ position: 'absolute', top: 0, bottom: 0, width: 1, left: `${minPct}%`, backgroundColor: colors.text, opacity: 0.4 }} />
      ) : null}
    </View>
  );
}

export function EmptyState({ icon = 'cube-outline', title, children, action }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 34 }}>
      <View style={{ width: 48, height: 48, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={colors.textMuted} />
      </View>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', textAlign: 'center' }}>{title}</Text>
      {children ? <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 18, textAlign: 'center', maxWidth: 340 }}>{children}</Text> : null}
      {action}
    </View>
  );
}

export function LoadingBlock({ label = 'Loading…' }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 36 }}>
      <ActivityIndicator color={colors.accent} />
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

/** Small stat tile (web: DashboardCard padding="sm"). */
export function StatTile({ label, value, sub, valueColor, onPress, style }) {
  const { colors } = useTheme();
  const body = (
    <>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: valueColor || colors.text, fontSize: 20, fontWeight: '800', marginTop: 4 }}>{value}</Text>
      {sub ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{sub}</Text> : null}
    </>
  );
  const base = [{ flexGrow: 1, flexBasis: '46%', minWidth: 140, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }, style];
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.8 : 1 }]}>
      {body}
    </Pressable>
  );
}

/** Rounded bordered card container. */
export function Card({ children, style, padded = true }) {
  const { colors } = useTheme();
  return (
    <View style={[{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' }, padded && { padding: 14 }, style]}>
      {children}
    </View>
  );
}

/** Two equal segmented buttons (web: grid-cols-2 toggle). */
export function Segmented({ options, value, onChange }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {options.map((o) => {
        const active = value === o.id;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.id)}
            style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.accent : colors.surfaceMuted }}
          >
            <Text style={{ color: active ? '#FFFFFF' : colors.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
