import { Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { Btn } from './controls';

/** Sticky bar above the bottom navigation, shown while a screen has unsaved changes. */
export function SaveBar({ message, detail, error, saving, disabled, onDiscard, onSave }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, paddingLeft: 14, borderRadius: radius.md, borderWidth: 1, borderColor: error ? colors.danger : colors.border, backgroundColor: colors.elevated }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={3} style={{ color: error ? colors.danger : colors.text, fontSize: 12, fontWeight: '700' }}>{error || message}</Text>
        {detail && !error ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{detail}</Text> : null}
      </View>
      <Btn size="sm" variant="ghost" title="Discard" disabled={saving} onPress={onDiscard} />
      <Btn size="sm" title="Save" loading={saving} disabled={disabled} onPress={onSave} />
    </View>
  );
}
