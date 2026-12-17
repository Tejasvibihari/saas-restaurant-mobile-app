import { Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SectionCard } from '../../components/section-card';
import { Chip, ChipRow, Field, Input, Notice } from '../../components/ui/controls';
import { ImageField, ToggleRow } from '../../components/ui/form-fields';
import { resolveMediaUrl } from '../../services/media';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { FLOATING_ICONS, normalizeSplash } from './branch-settings-model';

export function SplashPanel({ branch, restaurantName, mainSplash, theme, splash, onChange }) {
  const { colors } = useTheme();
  const inherited = !branch.isMainBranch && splash.useMainBranchSplash;
  const shown = inherited && mainSplash ? normalizeSplash(mainSplash) : splash;
  const title = restaurantName || branch.name;

  return (
    <>
      <SectionCard title="Splash screen">
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>Shown for a moment when customers scan a QR code, before the menu opens.</Text>
          <ToggleRow label="Show splash screen on QR scan" value={splash.enabled} onChange={(enabled) => onChange({ enabled })} />
          {branch.isMainBranch ? null : (
            <ToggleRow label="Use the main branch's splash screen" value={splash.useMainBranchSplash} onChange={(useMainBranchSplash) => onChange({ useMainBranchSplash })} />
          )}
          {inherited ? <Notice>Turn off sharing to customize this branch separately.</Notice> : null}
        </View>
      </SectionCard>

      <SectionCard title="Preview" action={shown.enabled ? `${shown.durationSeconds}s` : 'Disabled'}>
        <SplashPreview splash={shown} theme={theme} fallbackTitle={title} />
      </SectionCard>

      {inherited ? null : (
        <SectionCard title="Content">
          <View style={{ gap: 14 }}>
            <Field label="Floating background icons">
              <ChipRow scroll={false}>
                {FLOATING_ICONS.map((o) => (
                  <Chip key={o.id} icon={o.icon} label={o.label} active={splash.floatingIcon === o.id} onPress={() => onChange({ floatingIcon: o.id })} />
                ))}
              </ChipRow>
            </Field>
            <Field label="Header (small top label)">
              <Input value={splash.header} onChangeText={(header) => onChange({ header })} placeholder="e.g. Namaste & Welcome" />
            </Field>
            <Field label="Heading">
              <Input value={splash.heading} onChangeText={(heading) => onChange({ heading })} placeholder={title} />
            </Field>
            <Field label="Quote">
              <Input multiline value={splash.quote} onChangeText={(quote) => onChange({ quote })} />
            </Field>
            <Field label="Small description">
              <Input multiline value={splash.description} onChangeText={(description) => onChange({ description })} />
            </Field>
            <Field label="Footer text">
              <Input value={splash.footer} onChangeText={(footer) => onChange({ footer })} />
            </Field>
            <Field label="Auto-open delay">
              <ChipRow>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <Chip key={n} label={`${n}s`} active={splash.durationSeconds === n} onPress={() => onChange({ durationSeconds: n })} />
                ))}
              </ChipRow>
            </Field>
            <ImageField label="Splash logo (optional)" hint="Uses the restaurant logo if empty." value={splash.logoUrl} onChange={(logoUrl) => onChange({ logoUrl })} />
            <ImageField label="Extra illustration" hint="Shown below the heading, e.g. a Namaste icon." value={splash.extraImageUrl} onChange={(extraImageUrl) => onChange({ extraImageUrl })} />
          </View>
        </SectionCard>
      )}
    </>
  );
}

const ICON_SPOTS = [
  { top: 50, left: 18, size: 36, color: 'primaryColor', rotate: '-12deg' },
  { top: 90, right: 22, size: 30, color: 'secondaryColor', rotate: '12deg' },
  { bottom: 96, left: 24, size: 32, color: 'secondaryColor', rotate: '12deg' },
  { bottom: 60, right: 18, size: 40, color: 'primaryColor', rotate: '-12deg' },
];

function SplashPreview({ splash, theme, fallbackTitle }) {
  const icon = FLOATING_ICONS.find((o) => o.id === splash.floatingIcon && o.id !== 'none')?.icon;
  const title = splash.heading || fallbackTitle || 'Restaurant';
  const text = { color: theme.textColor, textAlign: 'center' };
  const pill = { overflow: 'hidden', color: '#FFFFFF', backgroundColor: theme.primaryColor, borderRadius: 16, fontWeight: '700' };
  return (
    <View style={{ minHeight: 400, padding: 22, alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden', borderRadius: radius.md, backgroundColor: theme.backgroundColor, opacity: splash.enabled ? 1 : 0.45 }}>
      {icon
        ? ICON_SPOTS.map(({ size, color, rotate, ...position }, i) => (
            <View key={i} pointerEvents="none" style={[{ position: 'absolute', opacity: 0.16, transform: [{ rotate }] }, position]}>
              <Ionicons name={icon} size={size} color={theme[color]} />
            </View>
          ))
        : null}
      {splash.header ? <Text style={[pill, { paddingHorizontal: 14, paddingVertical: 5, fontSize: 11 }]}>{splash.header}</Text> : <View />}
      <View style={{ alignItems: 'center', gap: 12, marginVertical: 18 }}>
        {splash.logoUrl ? (
          <Image source={{ uri: resolveMediaUrl(splash.logoUrl) }} style={{ width: 64, height: 64, borderRadius: 16 }} />
        ) : (
          <View style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primaryColor }}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>{title.slice(0, 2).toUpperCase()}</Text>
          </View>
        )}
        <Text style={[text, { fontSize: 22, fontWeight: '800' }]}>{title}</Text>
        {splash.extraImageUrl ? <Image source={{ uri: resolveMediaUrl(splash.extraImageUrl) }} style={{ width: 96, height: 96, borderRadius: 16 }} /> : null}
        {splash.quote ? <Text style={[text, { fontSize: 13, fontStyle: 'italic', opacity: 0.85 }]}>&ldquo;{splash.quote}&rdquo;</Text> : null}
        {splash.description ? <Text style={[text, { fontSize: 12, opacity: 0.75 }]}>{splash.description}</Text> : null}
      </View>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Text style={[pill, { paddingHorizontal: 20, paddingVertical: 9, fontSize: 12 }]}>Explore Menu</Text>
        {splash.footer ? <Text style={[text, { fontSize: 11, opacity: 0.65 }]}>{splash.footer}</Text> : null}
      </View>
    </View>
  );
}
