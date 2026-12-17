import { useCallback, useState } from 'react';
import { Image, Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { pickImageDataUrl, resolveMediaUrl } from '../../services/media';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { AppModal } from './AppModal';
import { Btn, Field, Input, Notice } from './controls';

/** Full-width on/off row with a native switch. */
export function ToggleRow({ label, hint, value, onChange, locked = false, changed = false }) {
  const { colors } = useTheme();
  const on = Boolean(value) && !locked;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: on ? colors.accent : colors.border,
        backgroundColor: colors.surfaceMuted,
        opacity: locked ? 0.65 : 1,
      }}
    >
      <Pressable accessible={false} disabled={locked} onPress={() => onChange(!on)} style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {locked ? <Ionicons name="lock-closed" size={12} color={colors.warning} /> : null}
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1 }}>{label}</Text>
          {changed && !locked ? <ChangedDot /> : null}
        </View>
        {locked || hint ? (
          <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 15, marginTop: 2 }}>
            {locked ? 'Disabled & locked by Super Admin' : hint}
          </Text>
        ) : null}
      </Pressable>
      <Switch
        accessibilityLabel={label}
        value={on}
        disabled={locked}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.border }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export function ChangedDot() {
  const { colors } = useTheme();
  return <View accessibilityLabel="Unsaved change" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />;
}

/** Equal-width single choice for 2-4 short options. */
export function Segmented({ options, value, onChange }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled: Boolean(opt.disabled) }}
            disabled={opt.disabled}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              minHeight: 38,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 7,
              backgroundColor: active ? colors.accent : 'transparent',
              opacity: opt.disabled ? 0.45 : 1,
            }}
          >
            <Text style={{ color: active ? '#FFFFFF' : colors.textMuted, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---- Colour ------------------------------------------------------------- */

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

const LIGHTNESS = [0.94, 0.8, 0.62, 0.46, 0.32, 0.18];
const PALETTE_ROWS = [
  ['#ffffff', '#e5e7eb', '#9ca3af', '#4b5563', '#1f2937', '#000000'],
  ...[0, 24, 42, 90, 140, 172, 205, 232, 265, 325].map((h) => LIGHTNESS.map((l) => hslToHex(h, 0.7, l))),
];

function parseHex(text, allowShort = false) {
  const clean = String(text ?? '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(clean)) return `#${clean}`;
  if (allowShort && /^[0-9a-f]{3}$/.test(clean)) return `#${clean.split('').map((c) => c + c).join('')}`;
  return '';
}

/** Swatch (opens a palette) + hex input. Only valid #rrggbb values reach onChange. */
export function ColorField({ label, hint, value, onChange, presets = [], changed }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(null); // text while the hex box is focused
  const current = parseHex(value, true) || '#165823';
  const invalid = typing !== null && !parseHex(typing, true);

  return (
    <Field label={label} hint={hint} right={changed ? <ChangedDot /> : null}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose ${label}, now ${current}`}
          onPress={() => setOpen(true)}
          style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: current, alignItems: 'center', justifyContent: 'center' }}
        />
        <View style={{ flex: 1 }}>
          <Input
            accessibilityLabel={`${label} hex code`}
            value={typing ?? current}
            invalid={invalid}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={7}
            onFocus={() => setTyping(current)}
            onChangeText={(text) => {
              setTyping(text);
              const hex = parseHex(text);
              if (hex) onChange(hex);
            }}
            onBlur={() => {
              const hex = parseHex(typing, true);
              if (hex && hex !== current) onChange(hex);
              setTyping(null);
            }}
          />
        </View>
      </View>
      {presets.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 2 }}>
          {presets.map((hex) => (
            <Swatch key={hex} hex={hex} size={32} selected={hex.toLowerCase() === current} onPress={() => onChange(hex)} />
          ))}
        </View>
      ) : null}

      <AppModal visible={open} onClose={() => setOpen(false)} title={label} actions={<Btn title="Done" onPress={() => setOpen(false)} />}>
        <View style={{ gap: 6 }}>
          {PALETTE_ROWS.map((row) => (
            <View key={row.join('')} style={{ flexDirection: 'row', gap: 6 }}>
              {row.map((hex) => (
                <Swatch key={hex} hex={hex} selected={hex === current} onPress={() => onChange(hex)} />
              ))}
            </View>
          ))}
        </View>
      </AppModal>
    </Field>
  );
}

function Swatch({ hex, size, selected, onPress }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Colour ${hex}`}
      accessibilityState={{ selected }}
      hitSlop={size ? 4 : 0}
      onPress={onPress}
      style={[
        { borderWidth: selected ? 3 : 1, borderColor: selected ? colors.text : colors.border, backgroundColor: hex },
        size ? { width: size, height: size, borderRadius: size / 2 } : { flex: 1, height: 32, borderRadius: 8 },
      ]}
    />
  );
}

/* ---- Image -------------------------------------------------------------- */

/** Upload / take photo / paste URL, with a preview. `aspect` is [w, h]. */
export function ImageField({ label, hint, value, onChange, aspect = [1, 1], changed }) {
  const { colors } = useTheme();
  const [error, setError] = useState('');
  const isData = String(value ?? '').startsWith('data:');

  const pick = async (source) => {
    setError('');
    try {
      const dataUrl = await pickImageDataUrl({ source, aspect });
      if (dataUrl) onChange(dataUrl);
    } catch (err) {
      setError(err?.message || "Couldn't read that photo.");
    }
  };

  return (
    <Field label={label} hint={hint} right={changed ? <ChangedDot /> : null}>
      <View style={{ flexDirection: 'row', gap: 12, padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}>
        <View style={{ width: 72, height: (72 * aspect[1]) / aspect[0], borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          {value ? (
            <Image accessibilityLabel={label} source={{ uri: resolveMediaUrl(value) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <Ionicons name="image-outline" size={20} color={colors.textMuted} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Btn size="sm" variant="secondary" icon="images-outline" title={value ? 'Change' : 'Upload'} onPress={() => pick('library')} />
            <Btn size="sm" variant="secondary" icon="camera-outline" accessibilityLabel="Take photo" onPress={() => pick('camera')} />
            {value ? <Btn size="sm" variant="dangerSoft" icon="trash-outline" accessibilityLabel={`Remove ${label}`} onPress={() => onChange('')} /> : null}
          </View>
          <Input
            small
            accessibilityLabel={`${label} URL`}
            value={isData ? '' : (value ?? '')}
            placeholder={isData ? 'New photo ready to save' : 'Or paste image URL'}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={onChange}
          />
        </View>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Field>
  );
}

/* ---- Date / time -------------------------------------------------------- */

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function sameDay(a, b) {
  return Boolean(a && b) && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatDate(date, withTime) {
  const day = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return withTime ? `${day}, ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : day;
}

/** Calendar picker. `value` is a Date or null; null is only sent when `clearable`. */
export function DateField({ label, value, onChange, withTime = false, clearable = false, placeholder = 'Select date', defaultTime = [0, 0] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [month, setMonth] = useState(() => new Date());

  const show = () => {
    const start = value ? new Date(value) : new Date();
    if (!value) start.setHours(defaultTime[0], defaultTime[1], 0, 0);
    setDraft(start);
    setMonth(new Date(start.getFullYear(), start.getMonth(), 1));
    setOpen(true);
  };
  const commit = (next) => {
    onChange(next);
    setOpen(false);
  };
  const shiftMonth = (by) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  const shiftTime = (minutes) =>
    setDraft((d) => {
      // Wrap within the chosen day so the steppers never change the date.
      const total = (d.getHours() * 60 + d.getMinutes() + minutes + 1440) % 1440;
      const next = new Date(d);
      next.setHours(Math.floor(total / 60), total % 60, 0, 0);
      return next;
    });

  const blanks = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(blanks).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const today = new Date();

  return (
    <Field label={label}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label || 'Date'}: ${value ? formatDate(value, withTime) : placeholder}`}
        onPress={show}
        style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}
      >
        <Ionicons name="calendar-outline" size={15} color={colors.textMuted} />
        <Text numberOfLines={1} style={{ flex: 1, color: value ? colors.text : colors.textMuted, fontSize: 13 }}>
          {value ? formatDate(value, withTime) : placeholder}
        </Text>
      </Pressable>

      <AppModal
        visible={open}
        onClose={() => setOpen(false)}
        title={label || 'Select date'}
        actions={
          <>
            {clearable && value ? <Btn variant="ghost" title="Clear" onPress={() => commit(null)} /> : null}
            <Btn variant="secondary" title="Cancel" onPress={() => setOpen(false)} />
            <Btn title="Set" onPress={() => commit(draft)} />
          </>
        }
      >
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Btn size="sm" variant="secondary" icon="chevron-back" accessibilityLabel="Previous month" onPress={() => shiftMonth(-1)} />
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
              {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </Text>
            <Btn size="sm" variant="secondary" icon="chevron-forward" accessibilityLabel="Next month" onPress={() => shiftMonth(1)} />
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((d, i) => (
              <Text key={i} style={{ flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>{d}</Text>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7)).map((week, w) => (
            <View key={w} style={{ flexDirection: 'row' }}>
              {week.map((day, i) => {
                if (!day) return <View key={i} style={{ flex: 1 }} />;
                const date = new Date(month.getFullYear(), month.getMonth(), day);
                const selected = sameDay(date, draft);
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={formatDate(date, false)}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (draft) date.setHours(draft.getHours(), draft.getMinutes(), 0, 0);
                      setDraft(date);
                    }}
                    style={{ flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: selected ? colors.accent : 'transparent' }}
                  >
                    <Text style={{ color: selected ? '#FFFFFF' : sameDay(date, today) ? colors.accent : colors.text, fontSize: 13, fontWeight: selected || sameDay(date, today) ? '800' : '500' }}>{day}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {withTime && draft ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Btn size="sm" variant="secondary" title="-1h" accessibilityLabel="One hour earlier" onPress={() => shiftTime(-60)} />
              <Btn size="sm" variant="secondary" title="-5m" accessibilityLabel="Five minutes earlier" onPress={() => shiftTime(-5)} />
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
                {draft.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
              </Text>
              <Btn size="sm" variant="secondary" title="+5m" accessibilityLabel="Five minutes later" onPress={() => shiftTime(5)} />
              <Btn size="sm" variant="secondary" title="+1h" accessibilityLabel="One hour later" onPress={() => shiftTime(60)} />
            </View>
          ) : null}
        </View>
      </AppModal>
    </Field>
  );
}

/* ---- Confirm ------------------------------------------------------------ */

/**
 * const [confirm, confirmNode] = useConfirm();
 * confirm({ title, message, confirmLabel, destructive, onConfirm: async () => {} })
 * Stays open with a spinner while onConfirm runs, and shows its error if it fails.
 */
export function useConfirm() {
  const [options, setOptions] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = useCallback((next) => {
    setError('');
    setOptions(next);
  }, []);
  const close = () => {
    if (!busy) setOptions(null);
  };
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await options.onConfirm();
      setOptions(null);
    } catch (err) {
      setError(err?.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const node = (
    <AppModal
      visible={Boolean(options)}
      onClose={close}
      dismissOnBackdrop={false}
      title={options?.title}
      description={options?.message}
      actions={
        <>
          <Btn variant="secondary" title={options?.cancelLabel || 'Cancel'} disabled={busy} onPress={close} />
          <Btn variant={options?.destructive ? 'danger' : 'primary'} title={options?.confirmLabel || 'Confirm'} loading={busy} onPress={run} />
        </>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
    </AppModal>
  );
  return [confirm, node];
}
